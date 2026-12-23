begin;
select plan(27);
select tests.seed_world();
create temp table o (name text primary key, id uuid);
grant all on o to public;
create function tests.oid(p_name text) returns uuid language sql stable security definer as $$ select id from o where name = p_name $$;
create function tests.on_shift(p_courier text) returns boolean language sql stable security definer as $$ select is_available from public.couriers where id = tests.id(p_courier) $$;
-- Places an order and leaves its courier signed in with it.
create function tests.take(p_name text, p_courier text, p_owner text default 'shop_owner') returns void language plpgsql as $$
begin
  insert into o select p_name, tests.place_order(p_owner);
  perform tests.login_as(tests.id(p_courier));
  perform public.accept_order(tests.oid(p_name));
end $$;

-- ------------------------------------------------ an order in hand
select tests.take('a', 'c1');
select throws_ok('select public.set_courier_availability(false)', 'P0001', 'shift_has_orders', 'not with an accepted order');
select public.advance_order(tests.oid('a'), 'picked_up');
select throws_ok('select public.set_courier_availability(false)', 'P0001', 'shift_has_orders', 'nor with one on the road');
select ok(tests.on_shift('c1'), 'the shift goes on');
select lives_ok('select public.set_courier_availability(true)', 'saying again that it is on is fine');

-- ------------------------------------------------ the shop's money in hand
select public.advance_order(tests.oid('a'), 'delivered');
select throws_ok('select public.set_courier_availability(false)', 'P0001', 'shift_has_cash', 'nor with the money of a delivered order');
select tests.login_as(tests.id('c2'));
select lives_ok('select public.set_courier_availability(false)', 'another courier is not held by it');
select tests.login_as(tests.id('shop_owner'));
select public.shop_receive_cash(array[tests.oid('a')]);
select tests.login_as(tests.id('c1'));
select lives_ok('select public.set_courier_availability(false)', 'once the shop has the money the shift ends');
select ok(not tests.on_shift('c1'), 'and it is over');
select public.set_courier_availability(true);

-- ------------------------------------------------ a cancelled order holds nobody
select tests.take('gone', 'c1');
select tests.login_as(tests.id('shop_owner'));
select public.cancel_order(tests.oid('gone'));
select tests.login_as(tests.id('c1'));
select lives_ok('select public.set_courier_availability(false)', 'a cancelled order holds nobody');
select public.set_courier_availability(true);

-- ------------------------------------------------ the customer sent the money to the shop
select tests.take('sent', 'c1');
select public.advance_order(tests.oid('sent'), 'picked_up');
select public.advance_order(tests.oid('sent'), 'delivered');
select tests.logout();
insert into public.order_transfers (order_id, state) values (tests.oid('sent'), 'waiting');
select tests.login_as(tests.id('c1'));
select lives_ok('select public.set_courier_availability(false)', 'a transfer is not in the courier''s pocket');
select public.set_courier_availability(true);
select tests.login_as(tests.id('shop_owner'));
select public.shop_refuse_transfer(tests.oid('sent'));
select tests.login_as(tests.id('c1'));
select throws_ok('select public.set_courier_availability(false)', 'P0001', 'shift_has_cash', 'until the shop says that it never came');
select tests.login_as(tests.id('shop_owner'));
select public.shop_receive_cash(array[tests.oid('sent')]);

-- ------------------------------------------------ nothing to collect, and a shop that is gone
select tests.login_as(tests.id('shop_owner'));
insert into o select 'free', id from public.request_courier('شارع 5', '+201234567890', 25);
select tests.login_as(tests.id('c1'));
select public.accept_order(tests.oid('free'));
select public.advance_order(tests.oid('free'), 'picked_up');
select public.advance_order(tests.oid('free'), 'delivered');
select lives_ok('select public.set_courier_availability(false)', 'an order with nothing to collect holds nobody');
select public.set_courier_availability(true);
select tests.take('erased', 'c1', 'shop2_owner');
select public.advance_order(tests.oid('erased'), 'picked_up');
select public.advance_order(tests.oid('erased'), 'delivered');
select throws_ok('select public.set_courier_availability(false)', 'P0001', 'shift_has_cash', 'the money of any shop counts');
select tests.login_as(tests.id('admin'));
select public.admin_erase_user(tests.id('shop2_owner'));
select tests.login_as(tests.id('c1'));
select lives_ok('select public.set_courier_availability(false)', 'a shop that was erased is owed nothing');

-- ------------------------------------------------ already off
select tests.logout();
insert into o select 'late', tests.place_order();
update public.orders set status = 'accepted', courier_id = tests.id('c1'), accepted_at = now() where id = tests.oid('late');
select tests.login_as(tests.id('c1'));
select lives_ok('select public.set_courier_availability(false)', 'a shift that is not on can be ended again');

-- ------------------------------------------------ the admin ends the shift of a courier who is stuck
select tests.login_as(tests.id('c1'));
select public.set_courier_availability(true);
select throws_ok(format('select public.admin_end_shift(%L)', tests.id('c1')), '42501', 'admin_only', 'not the courier');
select tests.login_as(tests.id('admin'));
select throws_ok(format('select public.admin_end_shift(%L)', tests.id('c1')), 'P0001', 'courier_has_orders', 'an order is moved or closed first');
select ok(tests.on_shift('c1'), 'so the shift goes on');
select tests.login_as(tests.id('c1'));
select public.advance_order(tests.oid('late'), 'picked_up');
select public.advance_order(tests.oid('late'), 'delivered');
select tests.login_as(tests.id('c1'));
select throws_ok('select public.set_courier_availability(false)', 'P0001', 'shift_has_cash', 'the shop did not confirm its money');
select tests.login_as(tests.id('admin'));
select lives_ok(format('select public.admin_end_shift(%L)', tests.id('c1')), 'the admin ends the shift anyway');
select ok(not tests.on_shift('c1'), 'and it is over');
select is((select details -> 'is_available' from public.admin_actions where target_id = tests.id('c1')::text order by at desc, id desc limit 1),
  '[true, false]'::jsonb, 'the admins'' log says who did it');
select throws_ok('select public.admin_end_shift(gen_random_uuid())', 'P0002', 'user_not_found', 'nobody to end it for');
select tests.login_as(tests.id('c1'));
select isnt_empty($$ select 1 from public.courier_cash() where order_id = tests.oid('late') $$, 'the courier still owes the money');
select tests.logout();
select ok(not has_function_privilege('anon', 'public.admin_end_shift(uuid)', 'execute'), 'closed to visitors');

-- ------------------------------------------------ suspending still ends it too
update public.couriers set is_available = true where id = tests.id('c1');
select tests.login_as(tests.id('admin'));
select lives_ok(format('select public.admin_set_courier_status(%L, ''suspended'')', tests.id('c1')), 'the admin suspends');
select ok(not tests.on_shift('c1'), 'which ends the shift');
select * from finish();
rollback;
