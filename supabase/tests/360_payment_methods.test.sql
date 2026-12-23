begin;
select plan(30);
select tests.seed_world();
insert into tests.ids values ('order', tests.place_order()), ('cash', tests.place_order()), ('old', tests.place_order());
create function tests.photo(p_order text) returns text language sql stable as $$
  select format('insert into storage.objects (bucket_id, name) values (''order-receipts'', %L)', tests.id(p_order) || '/transfer') $$;
create function tests.attach(p_order text) returns text language sql stable as $$
  select format('select public.attach_order_transfer(%L)', tests.id(p_order)) $$;
create function tests.pay(p_order text, p_method text) returns text language sql stable as $$
  select format('select public.set_order_payment(%L, %L)', tests.id(p_order), p_method) $$;
grant execute on all functions in schema tests to public;

-- ------------------------------------------------ the shop chooses
select tests.login_as(tests.id('shop_owner'));
select is((select accepts from public.my_shop()), '{cash,wallet,instapay}'::text[], 'a shop takes all three until it says otherwise');
select lives_ok($$ select public.set_shop_accepts('{cash,wallet}') $$, 'cash and a wallet');
select lives_ok($$ select public.set_shop_accepts('{cash,instapay}') $$, 'or cash and InstaPay');
select is((select accepts from public.my_shop()), '{cash,instapay}'::text[], 'and it is kept');
select throws_ok($$ select public.set_shop_accepts('{wallet}') $$, 'P0001', 'invalid_payment_methods', 'cash is always taken');
select throws_ok($$ select public.set_shop_accepts('{cash,gold}') $$, 'P0001', 'invalid_payment_methods', 'nothing else is');
select throws_ok('select public.set_shop_accepts(null)', 'P0001', 'invalid_payment_methods', 'nor nothing');
select throws_ok($$ update public.shops set accepts = '{cash,wallet}' $$, '42501', null, 'not by writing to the table');
select tests.logout();
select is((select accepts from public.shops where id = tests.id('shop2')), '{cash,wallet,instapay}'::text[], 'another shop is as it was');
insert into tests.ids values ('emp', tests.create_user('+201000000021', 'shop'));
select tests.login_as(tests.id('shop_owner'));
select public.add_shop_staff('+201000000021', 'سارة');
select tests.login_as(tests.id('emp'));
select public.accept_shop_invite((select id from public.my_shop_invites()));
select throws_ok($$ select public.set_shop_accepts('{cash,wallet}') $$, '42501', 'not_a_shop_account', 'an employee does not choose');

-- ------------------------------------------------ the courier says which
select tests.login_as(tests.id('c1'));
select throws_ok($$ select public.set_shop_accepts('{cash,wallet}') $$, '42501', 'not_a_shop_account', 'nor does a courier');
select public.accept_order(tests.id('order'));
select throws_ok(tests.pay('order', 'cash'), 'P0002', 'order_not_found', 'not before the order is in hand');
select public.advance_order(tests.id('order'), 'picked_up');
select results_eq('select order_id, accepts, paid_by, transfer_state from public.courier_payments()',
  $$ values (tests.id('order'), '{cash,instapay}'::text[], null::text, null::text) $$, 'the courier sees what this shop takes');
select throws_ok(tests.pay('order', 'wallet'), 'P0001', 'payment_method_off', 'and only that can be chosen');
select lives_ok(tests.pay('order', 'cash'), 'cash');
select throws_ok(tests.photo('order'), '42501', null, 'has no transfer to photograph');
select throws_ok(tests.attach('order'), 'P0002', 'order_not_found', 'or to send');
select lives_ok(tests.pay('order', 'instapay'), 'it was InstaPay after all');
select lives_ok(tests.photo('order'), 'so the photo is taken');
select lives_ok(tests.attach('order'), 'and sent');
select lives_ok(tests.pay('order', 'cash'), 'the transfer failed and the customer paid cash');
select is_empty('select * from public.order_transfers', 'nobody waits for that transfer now');
select tests.login_as(tests.id('c2'));
select throws_ok(tests.pay('order', 'instapay'), 'P0002', 'order_not_found', 'another courier says nothing about it');
select is_empty('select * from public.courier_payments()', 'or sees it');

-- ------------------------------------------------ after the delivery
select tests.login_as(tests.id('c1'));
select public.advance_order(tests.id('order'), 'delivered');
select throws_ok(tests.pay('order', 'instapay'), 'P0002', 'order_not_found', 'delivered: it stays');
select is((select paid_by from public.courier_cash()), 'cash', 'the courier''s list says how');
select tests.login_as(tests.id('shop_owner'));
select is((select paid_by from public.shop_cash()), 'cash', 'and so does the shop''s');

-- ------------------------------------------------ confirmed, and an app from before this
select tests.login_as(tests.id('c1'));
select public.accept_order(tests.id('cash'));
select public.advance_order(tests.id('cash'), 'picked_up');
select public.set_order_payment(tests.id('cash'), 'instapay');
select tests.logout();
insert into public.order_transfers (order_id, state) values (tests.id('cash'), 'confirmed');
select tests.login_as(tests.id('c1'));
select throws_ok(tests.pay('cash', 'cash'), 'P0001', 'transfer_confirmed', 'money that reached the shop is not cash');
select public.advance_order(tests.id('cash'), 'delivered');
select public.accept_order(tests.id('old'));
select public.advance_order(tests.id('old'), 'picked_up');
select lives_ok(tests.photo('old'), 'an app that names no method still sends the photo');
select lives_ok(tests.attach('old'), 'as before');

select * from finish();
rollback;
