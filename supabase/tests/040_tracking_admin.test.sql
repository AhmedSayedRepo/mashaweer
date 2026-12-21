begin;
select plan(13);
select tests.seed_world();
insert into tests.ids values ('order', tests.place_order());

-- Couriers report positions: c1 ~1 km from shop, cfar ~8 km away.
select tests.login_as(tests.id('c1'));
select lives_ok($$ select public.set_courier_availability(true) $$, 'c1 goes available');
select lives_ok($$ select public.update_my_location(31.0950, 29.9790) $$, 'c1 reports location');
select tests.logout();
select tests.login_as(tests.id('cfar'));
select public.set_courier_availability(true);
select public.update_my_location(31.1650, 29.9900);
select tests.logout();

select tests.login_as(tests.id('admin'));
select is((select array_agg(courier_id) from public.nearby_available_couriers(tests.id('order'))),
  array[tests.id('c1')], 'only couriers within 3 km are offered the order');
select is((select count(*)::int from public.nearby_available_couriers(tests.id('order'), 10000)),
  2, 'widening the radius to 10 km finds both');
select tests.logout();

select tests.login_as(tests.id('shop_owner'));
select throws_ok(format('select * from public.nearby_available_couriers(%L)', tests.id('order')),
  '42501', 'admin_only', 'a shop cannot list couriers');
select is((select count(*)::int from public.courier_locations), 0, 'shop cannot see courier positions before acceptance');
select tests.logout();

-- After acceptance: trail is stored, throttled to one point per 30 s
select tests.login_as(tests.id('c1'));
select public.accept_order(tests.id('order'));
select public.update_my_location(31.0900, 29.9770);
select public.update_my_location(31.0895, 29.9771);
select tests.logout();
select is((select count(*)::int from public.location_pings where order_id = tests.id('order')),
  1, 'two updates within 30 s store one trail point');

select tests.login_as(tests.id('shop_owner'));
select is((select count(*)::int from public.courier_locations), 1, 'shop sees its courier position while carrying the order');
select tests.logout();
select tests.login_as(tests.id('shop2_owner'));
select is((select count(*)::int from public.courier_locations), 0, 'another shop cannot see it');
select tests.logout();

-- Money actions are admin only
select tests.login_as(tests.id('c1'));
select throws_ok(format($$select public.record_day_pass(%L, 50)$$, tests.id('c1')),
  '42501', 'admin_only', 'a courier cannot record their own day pass');
select tests.logout();

select tests.login_as(tests.id('admin'));
select lives_ok(format($$select public.record_subscription_payment(%L, 2500, current_date, current_date + 30, 'instapay')$$,
  tests.id('shop2')), 'admin records a subscription payment');
select tests.logout();

-- Retention
update public.location_pings set recorded_at = now() - interval '91 days';
select is(public.purge_old_location_pings(), 1, 'pings older than 90 days are purged');
select tests.login_as(tests.id('shop_owner'));
select throws_ok($$ select public.purge_old_location_pings() $$, '42501', null, 'clients cannot purge');
select tests.logout();

select * from finish();
rollback;
