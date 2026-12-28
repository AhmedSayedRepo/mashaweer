begin;
select plan(30);
select tests.seed_world();
update public.subscriptions set with_relay = true;
update public.app_settings set value = '1' where key = 'join_same_customer';
update public.app_settings set value = '0' where key = 'auto_dispatch';

-- An order for this customer: 300 to collect, 25 for delivery.
create function tests.order_for(p_name text, p_phone text, p_owner text default 'shop_owner') returns void
language plpgsql as $$
declare v_id uuid;
begin
  perform tests.login_as(tests.id(p_owner));
  select id into v_id from public.create_order(31.0870, 29.9770, 'شارع 5، عمارة 12', p_phone, 25, 300);
  perform tests.logout();
  insert into tests.ids values (p_name, v_id);
end $$;
create function tests.order_is(p_name text) returns text language sql stable security definer as $$
  select status::text || ' ' || coalesce((select name from tests.ids i where i.id = o.courier_id), '-')
    from public.orders o where o.id = tests.id(p_name) $$;
create function tests.together(p_one text, p_two text) returns boolean language sql stable security definer as $$
  select coalesce((select group_id from public.orders where id = tests.id(p_one))
                  = (select group_id from public.orders where id = tests.id(p_two)), false) $$;
create function tests.photo(p_order text) returns text language sql stable as $$
  select format('insert into storage.objects (bucket_id, name) values (''order-receipts'', %L)', tests.id(p_order) || '/transfer') $$;
create function tests.transfer_is(p_order text) returns text language sql stable security definer as $$
  select state || ' ' || cardinality(covers) from public.order_transfers where order_id = tests.id(p_order) $$;
create function tests.sent(p_order text) returns timestamptz language sql stable security definer as $$
  select sent_at from public.order_transfers where order_id = tests.id(p_order) $$;
create function tests.received(p_order text) returns text language sql stable security definer as $$
  select received_via from public.order_cash where order_id = tests.id(p_order) and received_at is not null $$;
create temp table k (name text primary key, key text);
grant all on k to public;
grant execute on all functions in schema tests to public;

-- ------------------------------------------------ before the pickup, the second goes to the same courier
select tests.order_for('a', '+201234567890');
select tests.login_as(tests.id('c1'));
select public.accept_order(tests.id('a'));
select tests.logout();
select tests.order_for('b', '+201234567890');
select is(tests.order_is('b'), 'accepted c1', 'the second order of the same customer is theirs too');
select ok(tests.together('a', 'b'), 'and the two are one group');
select tests.order_for('other', '+201111111111');
select is(tests.order_is('other'), 'requested -', 'another customer''s order waits as usual');
select tests.order_for('elsewhere', '+201234567890', 'shop2_owner');
select is(tests.order_is('elsewhere'), 'requested -', 'so does the same customer''s order from another shop');
select tests.login_as(tests.id('c1'));
select results_eq('select count(*)::integer from public.courier_groups()', $$ values (2) $$, 'the courier''s app sees the group');
select public.advance_order(tests.id('a'), 'picked_up');
select public.advance_order(tests.id('b'), 'picked_up');
select tests.logout();
select tests.order_for('late', '+201234567890');
select is(tests.order_is('late'), 'requested -', 'after the pickup a new order is an ordinary one');

-- ------------------------------------------------ one payment, one photo, the total
select tests.login_as(tests.id('shop_owner'));
insert into k values ('shop', public.make_relay_key());
select tests.login_as(tests.id('c1'));
select public.set_order_payment(tests.id('a'), 'instapay');
select results_eq('select count(*)::integer from public.courier_payments() where paid_by = ''instapay''', $$ values (2) $$,
  'one choice is for both');
select lives_ok(tests.photo('a'), 'one photo');
select lives_ok(format('select public.attach_order_transfer(%L, true)', tests.id('a')), 'for both');
select is(tests.transfer_is('a'), 'waiting 1', 'it covers the other one');
select results_eq('select count(*)::integer from public.courier_payments() where transfer_state = ''waiting''', $$ values (2) $$,
  'and both show it');
set local role anon;
select results_eq(format('select id, amount_egp from public.relay_transfers(%L)', (select key from k where name = 'shop')),
  $$ values (tests.id('a'), 600::numeric) $$, 'Relay looks for the total');
select is(public.relay_transfer_result((select key from k where name = 'shop'), tests.id('a'), tests.sent('a'), 'confirmed', 300),
  'mismatch', 'one order''s money is not enough');
select is(public.relay_transfer_result((select key from k where name = 'shop'), tests.id('a'), tests.sent('a'), 'confirmed', 650),
  'confirmed', 'the total with both delivery fees is, as for one order');
select tests.logout();
select tests.login_as(tests.id('c1'));
select throws_ok(format('select public.set_order_payment(%L, ''cash'')', tests.id('b')), 'P0001', 'transfer_confirmed',
  'the other one cannot turn into cash after that');
select public.advance_order(tests.id('a'), 'delivered');
select public.advance_order(tests.id('b'), 'delivered');
select tests.logout();
select is(tests.received('a'), 'relay', 'the first is paid');
select is(tests.received('b'), 'relay', 'and so is the second');

-- ------------------------------------------------ two waiting orders: taking one brings the other
select tests.order_for('e', '+201222222222');
select tests.order_for('f', '+201222222222');
select tests.login_as(tests.id('c2'));
select public.accept_order(tests.id('e'));
select tests.logout();
select is(tests.order_is('f'), 'accepted c2', 'both are theirs');
select ok(tests.together('e', 'f'), 'as one group');
select tests.login_as(tests.id('shop_owner'));
select public.cancel_order(tests.id('f'));
select tests.logout();
select ok((select group_id is null from public.orders where id = tests.id('e')), 'a cancelled one leaves, and one alone is no group');

-- ------------------------------------------------ a courier who cannot take more
update public.couriers set is_available = false where id = tests.id('c2');
select tests.order_for('g', '+201222222222');
select is(tests.order_is('g'), 'requested -', 'a courier off shift is not given it');
update public.couriers set is_available = true where id = tests.id('c2');

-- ------------------------------------------------ the shop says the money came: once for the group
select tests.order_for('h', '+201333333333');
select tests.order_for('i', '+201333333333');
select tests.login_as(tests.id('c2'));
select public.accept_order(tests.id('h'));
select public.advance_order(tests.id('h'), 'picked_up');
select public.advance_order(tests.id('i'), 'picked_up');
select lives_ok(tests.photo('h'), 'a photo');
select public.attach_order_transfer(tests.id('h'), true);
select public.advance_order(tests.id('h'), 'delivered');
select public.advance_order(tests.id('i'), 'delivered');
-- Taken again from the list of money still owed: it is still for both.
select public.attach_order_transfer(tests.id('h'));
select is(tests.transfer_is('h'), 'waiting 1', 'a photo taken again is still for both');
select lives_ok(tests.photo('i'), 'a photo from the other one''s line');
select public.attach_order_transfer(tests.id('i'));
select is(tests.transfer_is('i'), 'waiting 1', 'whichever of the two it is taken from');
select tests.login_as(tests.id('shop_owner'));
select results_eq('select count(*)::integer, count(distinct transfer_id)::integer from public.shop_cash() where transfer_state = ''waiting''',
  $$ values (2, 1) $$, 'the shop sees two orders under one transfer');
select results_eq('select amount_egp from public.shop_transfers() where order_id in (tests.id(''h''), tests.id(''i''))', $$ values (600::numeric) $$,
  'with the total');
select is(public.shop_receive_cash(array[tests.id('h')]), 600::numeric, 'one yes is for both');
select tests.logout();
select is(tests.received('i'), 'shop', 'the second too');

-- ------------------------------------------------ an app that is not updated yet
select tests.order_for('j', '+201444444444');
select tests.order_for('m', '+201444444444');
select tests.login_as(tests.id('c2'));
select public.accept_order(tests.id('j'));
select public.advance_order(tests.id('j'), 'picked_up');
select public.advance_order(tests.id('m'), 'picked_up');
select tests.photo('j') \gexec
select public.attach_order_transfer(p_order => tests.id('j'));
select tests.logout();
select is(tests.transfer_is('j'), 'waiting 0', 'its photo is for its own order only');

select * from finish();
rollback;
