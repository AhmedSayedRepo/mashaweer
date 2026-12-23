begin;
select plan(65);
select tests.seed_world();
update public.subscriptions set with_relay = true;
insert into tests.ids values ('order', tests.place_order()), ('later', tests.place_order()), ('theirs', tests.place_order('shop2_owner'));
create function tests.photo(p_order text) returns text language sql stable as $$
  select format('insert into storage.objects (bucket_id, name) values (''order-receipts'', %L)', tests.id(p_order) || '/transfer') $$;
create function tests.attach(p_order text) returns text language sql stable as $$
  select format('select public.attach_order_transfer(%L)', tests.id(p_order)) $$;
create function tests.state(p_order text) returns text language sql stable security definer as $$
  select state from public.order_transfers where order_id = tests.id(p_order) $$;
create function tests.sent(p_order text) returns timestamptz language sql stable security definer as $$
  select sent_at from public.order_transfers where order_id = tests.id(p_order) $$;
create function tests.received(p_order text) returns text language sql stable security definer as $$
  select received_via from public.order_cash where order_id = tests.id(p_order) and received_at is not null $$;
create temp table k (name text primary key, key text);
grant all on k to public;
grant execute on all functions in schema tests to public;

-- ------------------------------------------------ the courier sends the photo
select tests.login_as(tests.id('c1'));
select throws_ok(tests.photo('order'), '42501', null, 'no photo on an order that is not theirs');
select public.accept_order(tests.id('order'));
select throws_ok(tests.photo('order'), '42501', null, 'nor before the order is in hand');
select public.advance_order(tests.id('order'), 'picked_up');
select throws_ok(tests.attach('order'), 'P0001', 'invalid_document', 'nothing to attach before the photo is uploaded');
select lives_ok(tests.photo('order'), 'at the door the courier uploads the photo of the transfer');
select lives_ok(tests.attach('order'), 'and attaches it');
select results_eq('select order_id, state from public.order_transfers', $$ values (tests.id('order'), 'waiting') $$, 'the courier sees that it waits');
select throws_ok($$ update public.order_transfers set state = 'confirmed' $$, '42501', null, 'and cannot confirm it');
select tests.login_as(tests.id('c2'));
select is_empty('select order_id from public.order_transfers', 'another courier does not see it');
select throws_ok(tests.attach('order'), 'P0002', 'order_not_found', 'or attach to it');
select is((select count(*)::integer from storage.objects), 0, 'or open the photo');
select tests.login_as(tests.id('shop2_owner'));
select is_empty('select order_id from public.order_transfers', 'nor does another shop');
select is((select count(*)::integer from storage.objects), 0, 'or open the photo');
select tests.login_as(tests.id('shop_owner'));
select isnt_empty('select order_id from public.order_transfers', 'the shop does');
select is((select count(*)::integer from storage.objects), 1, 'and opens the photo');

-- An order with nothing to collect has no transfer.
select public.request_courier('شارع 5', '+201234567890', 25); 
select tests.logout();
insert into tests.ids select 'free', id from public.orders where order_value_egp = 0;
select tests.login_as(tests.id('c2'));
select public.accept_order(tests.id('free'));
select public.advance_order(tests.id('free'), 'picked_up');
select throws_ok(tests.photo('free'), '42501', null, 'nothing to collect, nothing to photograph');

-- ------------------------------------------------ linking Relay
select tests.login_as(tests.id('c1'));
select throws_ok('select public.make_relay_key()', '42501', 'not_a_shop_account', 'only a shop links Relay');
select tests.logout();
insert into tests.ids values ('emp', tests.create_user('+201000000021', 'shop'));
select tests.login_as(tests.id('shop_owner'));
select public.add_shop_staff('+201000000021', 'سارة');
select tests.login_as(tests.id('emp'));
select public.accept_shop_invite((select id from public.my_shop_invites()));
select throws_ok('select public.make_relay_key()', '42501', 'not_a_shop_account', 'and only its owner');
select tests.login_as(tests.id('shop_owner'));
select is_empty('select * from public.relay_link()', 'not linked yet');
insert into k values ('old', public.make_relay_key());
insert into k values ('shop', public.make_relay_key());
select matches((select key from k where name = 'shop'), '^[0-9a-f]{64}$', 'a long random key');
select results_eq('select seen_at from public.relay_link()', $$ values (null::timestamptz) $$, 'made, but Relay has not called yet');
select throws_ok('select * from public.shop_relays', '42501', null, 'the keys themselves are closed');
select tests.login_as(tests.id('shop2_owner'));
insert into k values ('shop2', public.make_relay_key());
select tests.logout();
select is((select count(*)::integer from public.shop_relays where key_hash in (select key from k)), 0, 'only their hashes are kept');

-- ------------------------------------------------ Relay takes the photo
set local role anon;
select throws_ok($$ select * from public.relay_transfers('nonsense') $$, '42501', 'not_a_relay', 'a wrong key gets nothing');
select throws_ok($$ select * from public.relay_transfers(null) $$, '42501', 'not_a_relay', 'nor does none');
select throws_ok(format('select * from public.relay_transfers(%L)', (select key from k where name = 'old')), '42501', 'not_a_relay', 'a new key ends the old one');
select is_empty(format('select * from public.relay_transfers(%L)', (select key from k where name = 'shop2')), 'a shop''s Relay gets that shop''s transfers only');
select results_eq(format('select id, amount_egp, sent_at from public.relay_transfers(%L)', (select key from k where name = 'shop')),
  $$ values (tests.id('order'), 300::numeric, tests.sent('order')) $$, 'which one, and how much to look for');
select is_empty(format('select * from public.relay_transfers(%L)', (select key from k where name = 'shop')), 'given once');
select throws_ok('select public.relay_transfer_file(null, null)', '42501', null, 'the file''s place is only for our own function');
select tests.logout();
select is(public.relay_transfer_file((select key from k where name = 'shop'), tests.id('order')), tests.id('order') || '/transfer', 'which finds the photo');
select is(public.relay_transfer_file((select key from k where name = 'shop2'), tests.id('order')), null, 'for that shop''s Relay only');
update public.order_transfers set taken_at = now() - interval '11 minutes';
set local role anon;
select isnt_empty(format('select * from public.relay_transfers(%L)', (select key from k where name = 'shop')), 'a photo Relay never answered about is given again');

-- ------------------------------------------------ and answers
create function pg_temp.answer(p_key text, p_order text, p_state text, p_amount numeric default null, p_sent timestamptz default null) returns text language sql as $$
  select public.relay_transfer_result((select key from k where name = p_key), tests.id(p_order), coalesce(p_sent, tests.sent(p_order)), p_state, p_amount) $$;
select throws_ok($$ select pg_temp.answer('shop2', 'order', 'confirmed', 300) $$, 'P0002', 'order_not_found', 'another shop''s Relay confirms nothing');
select throws_ok($$ select pg_temp.answer('shop', 'order', 'nonsense') $$, 'P0001', 'invalid_transfer_state', 'an answer we do not know');
select is(pg_temp.answer('shop', 'order', 'checking'), 'checking', 'the photo is there, the message is not');
select is_empty(format('select * from public.relay_transfers(%L)', (select key from k where name = 'shop')), 'it is Relay''s to follow now');
select is(pg_temp.answer('shop', 'order', 'no_sms'), 'no_sms', 'no message came');
select is(pg_temp.answer('shop', 'order', 'confirmed', 200), 'mismatch', 'less money than the order is not a confirmation');
select is(pg_temp.answer('shop', 'order', 'confirmed'), 'mismatch', 'nor is one without the amount');
select is(pg_temp.answer('shop', 'order', 'confirmed', 300, now() - interval '1 day'), 'mismatch', 'an answer about an older photo changes nothing');
select is(pg_temp.answer('shop', 'order', 'confirmed', 300), 'confirmed', 'the message of the bank has the amount');
select is(pg_temp.answer('shop', 'order', 'no_sms'), 'confirmed', 'and nothing takes that back');

select tests.login_as(tests.id('c1'));
select throws_ok(tests.attach('order'), 'P0002', 'order_not_found', 'a confirmed photo stays as it is');
select public.advance_order(tests.id('order'), 'delivered');
select is_empty('select * from public.courier_cash()', 'delivered: the courier owes nothing');
select tests.logout();
select is(tests.received('order'), 'relay', 'the shop has it, confirmed by Relay');
select tests.login_as(tests.id('shop_owner'));
select results_eq('select received_via, transfer_state from public.shop_cash()', $$ values ('relay', 'confirmed') $$, 'and the list says so');
select isnt((select seen_at from public.relay_link()), null, 'Relay is heard from');

-- ------------------------------------------------ after the delivery
select tests.login_as(tests.id('c1'));
select public.accept_order(tests.id('later'));
select public.advance_order(tests.id('later'), 'picked_up');
select public.advance_order(tests.id('later'), 'delivered');
select is((select transfer_state from public.courier_cash()), null, 'cash until the courier says otherwise');
select lives_ok(tests.photo('later'), 'the customer transfers it later');
select lives_ok(tests.attach('later'), 'and the courier sends the photo then');
select is((select transfer_state from public.courier_cash()), 'waiting', 'still open until someone confirms it');
select tests.login_as(tests.id('shop_owner'));
select lives_ok(format('select public.shop_refuse_transfer(%L)', tests.id('later')), 'the shop finds no money in its account');
select is((select transfer_state from public.shop_cash() where received_at is null), 'refused', 'so it is with the courier again');
select throws_ok(format('select public.shop_refuse_transfer(%L)', tests.id('later')), 'P0002', 'order_not_found', 'once');
select throws_ok(format('select public.shop_refuse_transfer(%L)', tests.id('order')), 'P0002', 'order_not_found', 'what Relay confirmed cannot be refused');
select tests.login_as(tests.id('c1'));
select public.attach_order_transfer(tests.id('later'));
set local role anon;
select pg_temp.answer('shop', 'later', 'confirmed', 325);
select tests.logout();
select is(tests.received('later'), 'relay', 'the customer sent the delivery fee in the same transfer: the shop has its money');

-- ------------------------------------------------ the shop says it itself
select tests.login_as(tests.id('c2'));
select public.accept_order(tests.id('theirs'));
select public.advance_order(tests.id('theirs'), 'picked_up');
insert into storage.objects (bucket_id, name) values ('order-receipts', tests.id('theirs') || '/transfer');
select public.attach_order_transfer(tests.id('theirs'));
select public.advance_order(tests.id('theirs'), 'delivered');
select tests.login_as(tests.id('shop2_owner'));
select is(public.shop_receive_cash(array[tests.id('theirs')]), 300::numeric, 'a shop without Relay confirms a transfer by hand');
select tests.logout();
select is(tests.received('theirs'), 'shop', 'and it is written that the shop did');
set local role anon;
select is_empty(format('select * from public.relay_transfers(%L)', (select key from k where name = 'shop2')), 'nothing is left for Relay to check');
select tests.logout();

-- ------------------------------------------------ closing the link, and erasing
select tests.login_as(tests.id('shop_owner'));
select lives_ok('select public.remove_relay_key()', 'the owner ends the link');
select is_empty('select * from public.relay_link()', 'and it is gone');
set local role anon;
select throws_ok(format('select * from public.relay_transfers(%L)', (select key from k where name = 'shop')), '42501', 'not_a_relay', 'the key opens nothing any more');
select tests.logout();
update public.orders set status = 'cancelled' where shop_id = tests.id('shop2') and status <> 'delivered';
select tests.login_as(tests.id('admin'));
select public.admin_erase_user(tests.id('shop2_owner'));
select tests.logout();
select is((select count(*)::integer from public.order_transfers where order_id = tests.id('theirs')), 0, 'an erased shop leaves no transfer');
select is((select count(*)::integer from public.shop_relays), 0, 'and no key');
select ok(has_function_privilege('anon', 'public.relay_transfers(text)', 'execute')
  and not has_function_privilege('anon', 'public.make_relay_key()', 'execute')
  and not has_function_privilege('anon', 'public.shop_refuse_transfer(uuid)', 'execute')
  and not has_function_privilege('authenticated', 'public.relay_transfer_file(text, uuid)', 'execute')
  and not has_function_privilege('authenticated', 'public.relay_shop(text)', 'execute'), 'each function is open to its own caller only');
select * from finish();
rollback;
