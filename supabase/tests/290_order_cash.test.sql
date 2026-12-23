begin;
select plan(39);
select tests.seed_world();
insert into tests.ids values ('emp', tests.create_user('+201000000021', 'shop'));
update public.profiles set full_name = 'سارة' where id = tests.id('emp');
create temp table o (name text primary key, id uuid);
grant all on o to public;
create function tests.oid(p_name text) returns uuid language sql stable security definer as $$ select id from o where name = p_name $$;

-- A courier takes an order of a shop to the door. Every order from place_order collects 300.
create function tests.carry(p_name text, p_courier text, p_owner text default 'shop_owner') returns void
language plpgsql as $$
begin
  insert into o select p_name, tests.place_order(p_owner);
  perform tests.login_as(tests.id(p_courier));
  perform public.accept_order(tests.oid(p_name));
  perform public.advance_order(tests.oid(p_name), 'picked_up');
  perform tests.logout();
end $$;

-- ------------------------------------------------ orders from before the feature
select tests.carry('old', 'c1');
alter table public.orders disable trigger orders_cash_due;
update public.orders set status = 'delivered', delivered_at = now() where id = tests.oid('old');
alter table public.orders enable trigger orders_cash_due;
update public.orders set note = 'اتعدّل' where id = tests.oid('old');
select is_empty('select * from public.order_cash', 'an order delivered before this feature is never waiting for its money');

-- ------------------------------------------------ the money goes with the courier
select tests.carry('a', 'c1');
select is_empty('select * from public.order_cash', 'nothing is owed while the order is on the road');
select tests.login_as(tests.id('c1'));
select public.advance_order(tests.oid('a'), 'delivered');
select tests.logout();
select results_eq('select order_id, shop_id, courier_id, amount_egp, received_at from public.order_cash',
  $$ values (tests.oid('a'), tests.id('shop'), tests.id('c1'), 300::numeric, null::timestamptz) $$, 'delivered: the courier holds the order value, without the fee');

select tests.login_as(tests.id('shop_owner'));
insert into o select 'free', id from public.request_courier('شارع 5', '+201234567890', 25);
select tests.login_as(tests.id('c1'));
select public.accept_order(tests.oid('free'));
select public.advance_order(tests.oid('free'), 'picked_up');
select public.advance_order(tests.oid('free'), 'delivered');
select tests.logout();
select is((select count(*)::integer from public.order_cash), 1, 'an order with nothing to collect owes nothing');

-- However the order is closed.
select tests.carry('b', 'c1');
select tests.login_as(tests.id('admin'));
select public.admin_complete_order(tests.oid('b'));
select tests.carry('c', 'c2');
select tests.login_as(tests.id('c2'));
select is(public.deliver_order(tests.oid('c'), ''), 'ok', 'delivered from the code screen');
select tests.carry('gone', 'c2');
select tests.login_as(tests.id('admin'));
select public.cancel_order(tests.oid('gone'));
select tests.carry('other', 'c1', 'shop2_owner');
select tests.login_as(tests.id('c1'));
select public.advance_order(tests.oid('other'), 'delivered');
select tests.logout();
select set_eq('select order_id from public.order_cash', $$ select id from o where name in ('a', 'b', 'c', 'other') $$,
  'closed by the admin or with a code it is owed, cancelled it is not');

-- ------------------------------------------------ what each side sees
select tests.login_as(tests.id('shop_owner'));
select set_eq('select order_id from public.shop_cash()', $$ select id from o where name in ('a', 'b', 'c') $$, 'the shop sees its own money only');
select results_eq($$ select courier_name, amount_egp, dropoff_address, received_at from public.shop_cash() where order_id = tests.oid('a') $$,
  $$ values ('محمود', 300::numeric, 'شارع 5، عمارة 12، الدور 3', null::timestamptz) $$, 'who has it, how much and from which order');
select throws_ok('select * from public.order_cash', '42501', null, 'the table itself is closed');
select throws_ok('select * from public.courier_cash()', '42501', 'not_a_courier_account', 'a shop has no courier page');

select tests.login_as(tests.id('c1'));
select set_eq('select order_id from public.courier_cash()', $$ select id from o where name in ('a', 'b', 'other') $$, 'the courier sees what they hold for every shop');
select is((select shop_name from public.courier_cash() where order_id = tests.oid('other')), 'سوبر ماركت النور', 'with the name of the shop');
select throws_ok('select * from public.shop_cash()', '42501', 'not_a_shop_account', 'and has no shop page');
select throws_ok(format('select public.shop_receive_cash(array[%L]::uuid[])', tests.oid('a')), '42501', 'not_a_shop_account',
  'a courier cannot say that the shop got the money');

-- ------------------------------------------------ the shop confirms
select tests.login_as(tests.id('shop2_owner'));
select throws_ok(format('select public.shop_receive_cash(array[%L]::uuid[])', tests.oid('a')), 'P0002', 'order_not_found', 'nor can another shop');
select throws_ok(format('select public.shop_receive_cash(array[%L, %L]::uuid[])', tests.oid('other'), tests.oid('a')), 'P0002', 'order_not_found',
  'not even together with one of its own');
select is((select received_at from public.shop_cash()), null, 'which then stays as it was');

select tests.login_as(tests.id('shop_owner'));
select throws_ok('select public.shop_receive_cash(null)', 'P0002', 'order_not_found', 'nothing chosen');
select throws_ok('select public.shop_receive_cash(array[]::uuid[])', 'P0002', 'order_not_found', 'or an empty choice');
select throws_ok(format('select public.shop_receive_cash(array[%L]::uuid[])', tests.oid('old')), 'P0002', 'order_not_found', 'an old order has nothing to confirm');
select is(public.shop_receive_cash(array[tests.oid('a'), tests.oid('b')]), 600::numeric, 'several orders at once');
select set_eq('select order_id from public.shop_cash() where received_at is null', $$ select id from o where name = 'c' $$, 'only the rest is still out');
select is((select count(*)::integer from public.shop_cash() where received_at is not null), 2, 'what came in stays in the list');
select tests.login_as(tests.id('c1'));
select set_eq('select order_id from public.courier_cash()', $$ select id from o where name = 'other' $$, 'the courier no longer owes it');

-- An employee confirms too, and the owner sees that it was them. Again is harmless.
select tests.login_as(tests.id('shop_owner'));
select public.add_shop_staff('+201000000021', 'سارة');
select tests.login_as(tests.id('emp'));
select public.accept_shop_invite((select id from public.my_shop_invites()));
select is(public.shop_receive_cash(array[tests.oid('c'), tests.oid('a')]), 300::numeric, 'only what was not confirmed yet counts');
select tests.login_as(tests.id('shop_owner'));
select is((select received_by_name from public.shop_cash() where order_id = tests.oid('c')), 'سارة', 'the owner sees who took it');
select is((select received_by_me from public.shop_cash() where order_id = tests.oid('c')), false, 'and that it was not them');
select is((select received_by_me from public.shop_cash() where order_id = tests.oid('a')), true, 'a second tap does not change who took it first');

-- ------------------------------------------------ how long things stay in the list
select tests.logout();
update public.order_cash set received_at = now() - interval '8 days' where order_id = tests.oid('a');
update public.order_cash set delivered_at = now() - interval '90 days' where order_id = tests.oid('other');
select tests.login_as(tests.id('shop_owner'));
select is_empty($$ select 1 from public.shop_cash() where order_id = tests.oid('a') $$, 'received money leaves the list after a week');
select tests.login_as(tests.id('shop2_owner'));
select isnt_empty('select 1 from public.shop_cash()', 'money still out never does');

-- ------------------------------------------------ the order changes afterwards
select tests.logout();
select tests.carry('late', 'c2');
select tests.login_as(tests.id('shop_owner'));
select throws_ok(format('select public.shop_receive_cash(array[%L]::uuid[])', tests.oid('late')), 'P0002', 'order_not_found', 'not before the customer paid');

-- ------------------------------------------------ closed to the public
select tests.logout();
select ok(not has_function_privilege('anon', 'public.shop_cash()', 'execute'), 'no visitor reads a shop''s money');
select ok(not has_function_privilege('anon', 'public.courier_cash()', 'execute'), 'nor a courier''s');
select ok(not has_function_privilege('anon', 'public.shop_receive_cash(uuid[])', 'execute'), 'nor confirms');
select ok(not has_function_privilege('authenticated', 'public.add_order_cash()', 'execute'), 'the trigger is internal');

-- ------------------------------------------------ an erased shop is owed nothing
select tests.login_as(tests.id('c2'));
select public.advance_order(tests.oid('late'), 'delivered');
select isnt_empty('select 1 from public.courier_cash()', 'the courier owes the shop');
select tests.login_as(tests.id('admin'));
select public.admin_erase_user(tests.id('shop2_owner'));
select tests.login_as(tests.id('c1'));
select is_empty('select 1 from public.courier_cash()', 'but not one whose account was erased');
select tests.login_as(tests.id('admin'));
select public.admin_erase_user(tests.id('c2'));
select tests.login_as(tests.id('shop_owner'));
select isnt_empty($$ select 1 from public.shop_cash() where order_id = tests.oid('late') and received_at is null $$, 'an erased courier''s debt stays with the shop');
select is(public.shop_receive_cash(array[tests.oid('late')]), 300::numeric, 'and can still be closed');
select * from finish();
rollback;
