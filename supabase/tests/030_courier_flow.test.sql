begin;
select plan(21);
select tests.seed_world();
insert into tests.ids values ('order', tests.place_order());

-- Who can see an open order
select tests.login_as(tests.id('c1'));
select is((select count(*)::int from public.orders), 0, 'a courier does not read an open order from the table');
select is((select count(*)::int from public.courier_board()), 1, 'courier in the zone finds it on their board');
select is((select count(*)::int from public.order_contacts), 0, 'courier cannot see customer phone before accepting');
select is((select count(*)::int from public.shops), 0, 'nor the shop''s row');
select tests.logout();

select tests.login_as(tests.id('cother'));
select is((select count(*)::int from public.orders), 0, 'courier from another zone does not see it');
select throws_ok(format('select public.accept_order(%L)', tests.id('order')),
  'P0002', 'order_not_found', 'courier from another zone cannot accept');
select tests.logout();

-- Day pass is required
delete from public.courier_day_passes where courier_id = tests.id('c2');
select tests.login_as(tests.id('c2'));
select throws_ok($$ select public.set_courier_availability(true) $$,
  'P0001', 'day_pass_required', 'no day pass: cannot go available');
select throws_ok(format('select public.accept_order(%L)', tests.id('order')),
  'P0001', 'day_pass_required', 'no day pass: cannot accept');
select lives_ok($$ select public.set_courier_availability(false) $$, 'can always go unavailable');
select tests.logout();

-- First courier wins
select tests.login_as(tests.id('c1'));
select lives_ok(format('select public.accept_order(%L)', tests.id('order')), 'first courier accepts');
select is((select count(*)::int from public.order_contacts), 1, 'accepted courier now sees customer phone');
select is((select dropoff_address from public.orders), 'شارع 5، عمارة 12، الدور 3', 'and the order itself');
select tests.logout();

select tests.login_as(tests.id('cfar'));
select throws_ok(format('select public.accept_order(%L)', tests.id('order')),
  'P0001', 'order_already_taken', 'second courier gets order_already_taken');
select is((select count(*)::int from public.orders), 0, 'other couriers no longer see the taken order');
select tests.logout();

-- Shop sees the courier carrying its order
select tests.login_as(tests.id('shop_owner'));
select is((select plate_number from public.couriers), 'م ط 123', 'shop sees the assigned courier');
select tests.logout();

-- Status flow
select tests.login_as(tests.id('c1'));
select throws_ok(format($$select public.advance_order(%L, 'delivered')$$, tests.id('order')),
  'P0001', 'invalid_status_transition', 'cannot skip picked_up');
select lives_ok(format($$select public.advance_order(%L, 'picked_up')$$, tests.id('order')), 'picked up');
select tests.logout();

select tests.login_as(tests.id('shop_owner'));
select throws_ok(format('select public.cancel_order(%L)', tests.id('order')),
  'P0001', 'order_cannot_be_cancelled', 'shop cannot cancel after pick-up');
select tests.logout();

select tests.login_as(tests.id('c1'));
select lives_ok(format($$select public.advance_order(%L, 'delivered')$$, tests.id('order')), 'delivered');
select is((select count(*)::int from public.order_contacts), 0, 'customer phone hidden from courier after delivery');
select tests.logout();

select is((select array_agg(status::text order by id) from public.order_events where order_id = tests.id('order')),
  array['requested', 'accepted', 'picked_up', 'delivered'], 'every status change is logged in order');

select * from finish();
rollback;
