begin;
select plan(36);
select tests.seed_world();
-- The fixtures' couriers were approved before the launch, like the trial ones: no free days.
delete from public.courier_day_passes where courier_id = tests.id('c1');
update public.couriers set is_available = false where id = tests.id('c1');
insert into public.admin_accounts (user_id, is_super) values (tests.id('admin'), true) on conflict (user_id) do update set is_super = true;
insert into tests.ids values ('admin2', tests.create_user('+201000000031', 'shop'));
update public.profiles set role = 'admin' where id = tests.id('admin2');
insert into tests.ids values ('trial', tests.create_user('+201000000042', 'courier'));
insert into public.couriers (id, plate_number, zone_id) values (tests.id('trial'), 'ت ج 2', tests.id('zone'));
insert into tests.ids values ('new', tests.create_user('+201000000041', 'courier'));
insert into public.couriers (id, plate_number, zone_id) values (tests.id('new'), 'ج د 1', tests.id('zone'));
create function tests.free_until(p_courier text) returns date language sql stable security definer as $$
  select free_until from public.couriers where id = tests.id(p_courier) $$;
create function tests.shift_days(p_courier text) returns integer language sql stable security definer as $$
  select count(*)::integer from public.courier_shift_days where courier_id = tests.id(p_courier) $$;
create function tests.week(p_back integer, p_key text) returns text language sql stable as $$
  select public.admin_weekly_numbers(4) -> 'weeks' -> p_back ->> p_key $$;
grant execute on all functions in schema tests to public;

-- ------------------------------------------------ before the launch
select tests.login_as(tests.id('admin'));
select public.admin_set_courier_status(tests.id('trial'), 'approved');
select is(tests.free_until('trial'), public.cairo_today() - 1, 'approved in the trial: no free days');
select is(tests.free_until('new'), null, 'nothing before the approval');
select tests.logout();
select is(public.courier_has_day_pass(tests.id('trial')), false, 'and they owe today''s fee');
select tests.login_as(tests.id('admin2'));
select throws_ok('select public.admin_set_launch_campaign(true)', '42501', 'super_admin_only', 'only the super admin launches');
select tests.login_as(tests.id('new'));
select throws_ok('select public.admin_set_launch_campaign(true)', '42501', 'super_admin_only', 'not a courier');
select tests.login_as(tests.id('admin'));
select lives_ok('select public.admin_set_launch_campaign(true)', 'the launch');

-- ------------------------------------------------ the free days
select public.admin_set_courier_status(tests.id('trial'), 'suspended');
select public.admin_set_courier_status(tests.id('trial'), 'approved');
select is(tests.free_until('trial'), public.cairo_today() - 1, 'approving a trial courier again gives nothing');
select lives_ok($$ select public.admin_set_courier_status(tests.id('new'), 'approved') $$, 'the admin approves');
select is(tests.free_until('new'), public.cairo_today() + 13, 'two weeks, counting today');
select tests.login_as(tests.id('new'));
select is(public.my_day_pass(), true, 'their app knows nothing is owed');
select lives_ok($$ select public.set_courier_availability(true) $$, 'they start the shift unpaid');
select is(tests.shift_days('new'), 1, 'and the day is noted');
select results_eq('select paid from public.courier_fee()', $$ values (true) $$, 'no fee screen for them');
select throws_ok($$ update public.couriers set free_until = '2030-01-01' $$, '42501', null, 'a courier cannot give themselves more');
select tests.logout();
select is((select count(*)::integer from public.courier_day_passes where courier_id = tests.id('new')), 0, 'no payment is recorded');

-- The last free day, and the day after.
update public.couriers set free_until = public.cairo_today() where id = tests.id('new');
select is(public.courier_has_day_pass(tests.id('new')), true, 'free on the last day');
select tests.login_as(tests.id('admin'));
select public.admin_set_launch_campaign(false);
select tests.logout();
select is(public.courier_has_day_pass(tests.id('new')), false, 'stopping the campaign: everyone pays');
select tests.login_as(tests.id('admin'));
select public.admin_set_launch_campaign(true);
select tests.logout();
select is(public.courier_has_day_pass(tests.id('new')), true, 'starting it again: what is left is theirs');
update public.couriers set free_until = public.cairo_today() - 1 where id = tests.id('new');
select is(public.courier_has_day_pass(tests.id('new')), false, 'owed again the day after');
select tests.login_as(tests.id('new'));
select public.set_courier_availability(false);
select throws_ok($$ select public.set_courier_availability(true) $$, 'P0001', 'day_pass_required', 'and the shift does not start');

-- Suspending and approving again doesn't start them over.
select tests.login_as(tests.id('admin'));
select public.admin_set_courier_status(tests.id('new'), 'suspended');
select public.admin_set_courier_status(tests.id('new'), 'approved');
select is(tests.free_until('new'), public.cairo_today() - 1, 'once only');
select public.admin_set_courier_status(tests.id('c1'), 'approved');
select is(tests.free_until('c1'), public.cairo_today() - 1, 'approving an approved courier gives nothing');
select public.admin_set_launch_campaign(false);
select tests.logout();

-- ------------------------------------------------ the weekly numbers
select tests.login_as(tests.id('shop_owner'));
select throws_ok('select public.admin_weekly_numbers()', '42501', 'admin_only', 'only the admin');
select tests.logout();
-- Last week: shop asks every day, c2 delivers one a day; one more is cancelled before anyone takes it.
create temp table wk as select public.cairo_today() - ((extract(dow from public.cairo_today())::integer + 1) % 7) - 7 as first_day;
grant all on wk to public;
update public.app_settings set value = to_jsonb((select first_day::text from wk)) where key = 'shift_days_since';
delete from public.courier_shift_days;
insert into public.orders (shop_id, courier_id, zone_id, dropoff_location, dropoff_address, delivery_fee_egp, status, requested_at, accepted_at, delivered_at)
select tests.id('shop'), tests.id('c2'), tests.id('zone'), 'SRID=4326;POINT(31.087 29.977)', 'شارع 1', 25, 'delivered',
       (d + time '12:00') at time zone 'Africa/Cairo', (d + time '12:04') at time zone 'Africa/Cairo', (d + time '12:30') at time zone 'Africa/Cairo'
  from wk, lateral (select first_day + n as d from generate_series(0, 6) n) days;
insert into public.orders (shop_id, zone_id, dropoff_location, dropoff_address, delivery_fee_egp, status, requested_at, cancelled_at)
select tests.id('shop2'), tests.id('zone'), 'SRID=4326;POINT(31.087 29.977)', 'شارع 2', 25, 'cancelled',
       (first_day + time '13:00') at time zone 'Africa/Cairo', (first_day + time '13:10') at time zone 'Africa/Cairo' from wk;
insert into public.courier_shift_days (courier_id, day) select tests.id('c2'), first_day from wk;
-- shop2 had a free trial and then paid; shop had none.
delete from public.subscriptions;
insert into public.subscriptions (shop_id, amount_egp, starts_on, ends_on, method, created_at)
select tests.id('shop2'), 0, first_day, first_day + 13, 'cash', (first_day + time '10:00') at time zone 'Africa/Cairo' from wk;
insert into public.subscriptions (shop_id, amount_egp, starts_on, ends_on, method, created_at)
select tests.id('shop2'), 2000, first_day + 14, first_day + 44, 'cash', (first_day + time '11:00') at time zone 'Africa/Cairo' from wk;
insert into public.subscriptions (shop_id, amount_egp, starts_on, ends_on, method)
values (tests.id('shop'), 2500, public.cairo_today(), public.cairo_today() + 30, 'cash');

select tests.login_as(tests.id('admin'));
select is(jsonb_array_length(public.admin_weekly_numbers(4) -> 'weeks'), 4, 'four weeks, newest first');
select is(tests.week(1, 'from'), (select first_day::text from wk), 'weeks start on Saturday');
select is(tests.week(1, 'shops_every_day'), '1', 'one shop asked every day');
select is(tests.week(1, 'shops_ordered'), '2', 'of the two that asked');
select is(tests.week(1, 'shift_days'), '7', 'a day with a shift or an accepted order, counted once');
select is(tests.week(1, 'shift_delivered'), '7', 'what was delivered in them');
select is(tests.week(1, 'avg_accept_min'), '4.0', 'minutes until a courier took it');
select is(tests.week(1, 'cancelled_unaccepted'), '1', 'cancelled before anyone took it');
select is(tests.week(1, 'trial_shops') || '/' || tests.week(1, 'trial_paid'), '1/1', 'the trial shop paid');
select is(tests.week(3, 'shift_days'), null, 'no shift numbers from before they were recorded');
select tests.logout();

-- c2 first delivered a week before last week, and again in their second week (last week).
insert into public.orders (shop_id, courier_id, zone_id, dropoff_location, dropoff_address, delivery_fee_egp, status, requested_at, accepted_at, delivered_at)
select tests.id('shop'), tests.id('c2'), tests.id('zone'), 'SRID=4326;POINT(31.087 29.977)', 'شارع 3', 25, 'delivered', at, at, at
  from wk, lateral (select (first_day - 7 + time '12:00') at time zone 'Africa/Cairo' as at) x;
select tests.login_as(tests.id('admin'));
select is(tests.week(1, 'second_week_couriers'), '1', 'their second week is over');
select is(tests.week(1, 'second_week_stayed'), '1', 'and they delivered in it');
select is(tests.week(3, 'second_week_couriers'), '0', 'it was not over yet back then');

select * from finish();
rollback;
