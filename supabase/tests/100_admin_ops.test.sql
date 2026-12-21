begin;
select plan(24);
select tests.seed_world();
select tests.place_order() as o1 \gset
select tests.place_order() as o2 \gset
insert into tests.ids values ('o1', :'o1'), ('o2', :'o2');

-- ------------------------------------------------------------- live map
select tests.login_as(tests.id('c1'));
select lives_ok($$ select public.update_my_location(31.086, 29.977) $$, 'courier sends a position');
select tests.logout();

select tests.login_as(tests.id('admin'));
select is((select count(*)::int from public.admin_map_couriers()), 4, 'admin sees every approved courier');
select is((select lng || ',' || lat from public.admin_map_couriers() where courier_id = tests.id('c1')),
  '31.086,29.977', 'with their last position');
select is((select lat from public.admin_map_couriers() where courier_id = tests.id('c2')), null,
  'a courier who never sent a position has none');
select ok((select has_day_pass from public.admin_map_couriers() where courier_id = tests.id('c1')), 'day pass shown');
select is((select count(*)::int from public.admin_map_orders()), 2, 'both open orders are on the map');
select is((select round(shop_lat::numeric, 3) || ',' || round(dropoff_lat::numeric, 3)
             from public.admin_map_orders() where order_id = tests.id('o1')),
  '29.976,29.977', 'order carries the shop and drop-off points');
select tests.logout();

select tests.login_as(tests.id('shop_owner'));
select throws_ok($$ select * from public.admin_map_couriers() $$, '42501', 'admin_only', 'a shop cannot see the courier map');
select throws_ok($$ select * from public.admin_map_orders() $$, '42501', 'admin_only', 'a shop cannot see all orders on the map');
select tests.logout();

-- ---------------------------------------------------- manual assignment
select tests.login_as(tests.id('c1'));
select throws_ok(format('select public.admin_assign_order(%L, %L)', tests.id('o1'), tests.id('c1')),
  '42501', 'admin_only', 'a courier cannot assign');
select tests.logout();

update public.couriers set status = 'suspended' where id = tests.id('cfar');
select tests.login_as(tests.id('admin'));
select throws_ok(format('select public.admin_assign_order(%L, %L)', tests.id('o1'), tests.id('cfar')),
  'P0001', 'courier_not_approved', 'cannot give an order to a suspended courier');
select lives_ok(format('select public.admin_assign_order(%L, %L)', tests.id('o1'), tests.id('c2')), 'admin assigns');
select is((select status::text || ':' || (courier_id = tests.id('c2'))::text from public.orders where id = tests.id('o1')),
  'accepted:true', 'order is accepted by that courier');
select is((select actor_id from public.order_events where order_id = tests.id('o1') and status = 'accepted'),
  tests.id('admin'), 'the history says the admin did it');
select throws_ok(format('select public.admin_assign_order(%L, %L)', tests.id('o1'), tests.id('c1')),
  'P0001', 'order_already_taken', 'cannot reassign a taken order');
select throws_ok(format('select public.admin_assign_order(%L, %L)', gen_random_uuid(), tests.id('c1')),
  'P0002', 'order_not_found', 'unknown order');
select tests.logout();

select tests.login_as(tests.id('c2'));
select lives_ok(format('select public.advance_order(%L, %L)', tests.id('o1'), 'picked_up'), 'assigned courier picks up');
select lives_ok(format('select public.advance_order(%L, %L)', tests.id('o1'), 'delivered'), 'and delivers');
select tests.logout();

-- --------------------------------------------------------------- reports
select tests.login_as(tests.id('admin'));
select is((public.admin_report(public.cairo_today() - 6, public.cairo_today()) -> 'totals' ->> 'orders')::int, 2,
  'report counts the orders');
select is((public.admin_report(public.cairo_today() - 6, public.cairo_today()) -> 'totals' ->> 'delivered')::int, 1,
  'and the delivered ones');
select is((public.admin_report(public.cairo_today() - 6, public.cairo_today()) -> 'couriers' -> 0 ->> 'id')::uuid,
  tests.id('c2'), 'per courier');
select is((public.admin_report(public.cairo_today() - 6, public.cairo_today()) -> 'income' ->> 'day_passes')::numeric,
  200::numeric, 'income from today''s day passes');
select throws_ok($$ select public.admin_report(public.cairo_today(), public.cairo_today() - 1) $$,
  'P0001', 'invalid_range', 'range must go forward');
select tests.logout();

select tests.login_as(tests.id('shop_owner'));
select throws_ok($$ select public.admin_report(public.cairo_today(), public.cairo_today()) $$,
  '42501', 'admin_only', 'a shop cannot read reports');
select tests.logout();

select * from finish();
rollback;
