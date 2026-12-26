begin;
select plan(44);
select tests.seed_world();

-- Records what would be pushed, instead of sending it.
create table tests.pushed (tokens text[], title text);
create or replace function public.send_push(p_tokens text[], p_title text, p_body text, p_data jsonb) returns void
language sql security definer set search_path = '' as $$ insert into tests.pushed values (p_tokens, p_title) $$;
insert into public.push_tokens (token, user_id) values
  ('ExponentPushToken[c1]', tests.id('c1')), ('ExponentPushToken[c2]', tests.id('c2')), ('ExponentPushToken[shop]', tests.id('shop_owner'));

-- ------------------------------------------------- the tracking code
insert into tests.ids values ('o1', tests.place_order());
select tests.login_as(tests.id('c1'));
select throws_ok($$ select track_token from public.orders $$, '42501', null, 'a courier cannot read the customer''s tracking code');
select is((select count(*)::int from public.courier_board()), 1, 'but still finds the open order on the board');
select tests.logout();
select tests.login_as(tests.id('shop_owner'));
select is((select length(track_token) from public.shop_order_share(tests.id('o1'))), 32, 'the shop still gets it to share');
select tests.logout();
select is((select count(*)::int from information_schema.columns c
            where c.table_schema = 'public' and c.table_name = 'orders' and c.column_name not in ('track_token', 'dropoff_location')
              and not has_column_privilege('authenticated', 'public.orders', c.column_name, 'select')), 0,
  'every other order column stays readable (RLS decides the rows)');

-- ------------------------------------------- the admin gives an order
truncate tests.pushed;
select tests.login_as(tests.id('admin'));
select lives_ok(format('select public.admin_assign_order(%L, %L)', tests.id('o1'), tests.id('c1')), 'admin assigns c1');
select tests.logout();
select ok(exists (select 1 from tests.pushed where tokens = array['ExponentPushToken[c1]']), 'the courier hears about an order the admin gave them');
select ok(exists (select 1 from tests.pushed where tokens = array['ExponentPushToken[shop]']), 'and so does the shop');

-- ------------------------------------------------ a courier vanished
select tests.login_as(tests.id('c1'));
select public.advance_order(tests.id('o1'), 'picked_up');
select throws_ok(format('select public.admin_reassign_order(%L, %L, %L)', tests.id('o1'), tests.id('c1'), tests.id('c2')),
  '42501', 'admin_only', 'a courier cannot reassign');
select throws_ok(format('select public.admin_complete_order(%L)', tests.id('o1')), '42501', 'admin_only', 'or close an order as the admin');
select tests.logout();

truncate tests.pushed;
select tests.login_as(tests.id('admin'));
select throws_ok(format('select public.admin_reassign_order(%L, %L, %L)', tests.id('o1'), tests.id('c2'), tests.id('cfar')),
  'P0001', 'order_changed', 'nothing happens when the order is no longer with the courier the admin saw');
select throws_ok(format('select public.admin_reassign_order(%L, %L, %L)', tests.id('o1'), tests.id('c1'), tests.id('c1')),
  'P0001', 'order_changed', 'or when it is the same courier');
select throws_ok(format('select public.admin_reassign_order(%L, %L, %L)', gen_random_uuid(), tests.id('c1'), tests.id('c2')),
  'P0002', 'order_not_found', 'an unknown order is reported');
select lives_ok(format('select public.admin_reassign_order(%L, %L, %L)', tests.id('o1'), tests.id('c1'), tests.id('c2')),
  'the admin moves a picked-up order to another courier');
select is((select (status, courier_id, picked_up_at is null)::text from public.orders where id = tests.id('o1')),
  ('accepted'::public.order_status, tests.id('c2'), true)::text, 'who starts again from the pick-up');
select tests.logout();
select ok(exists (select 1 from tests.pushed where tokens = array['ExponentPushToken[c2]']), 'the new courier is told');
select ok(exists (select 1 from tests.pushed where tokens = array['ExponentPushToken[c1]']), 'and the old one');

select tests.login_as(tests.id('c1'));
select throws_ok(format('select public.advance_order(%L, %L)', tests.id('o1'), 'picked_up'), 'P0002', 'order_not_found', 'the old courier has lost it');
select is((select count(*)::int from public.order_contacts), 0, 'and no longer sees the customer');
select tests.logout();

select tests.login_as(tests.id('admin'));
select throws_ok(format('select public.admin_complete_order(%L)', tests.id('o1')), 'P0001', 'invalid_status_transition', 'only a picked-up order can be closed');
select tests.logout();
select tests.login_as(tests.id('c2'));
select public.advance_order(tests.id('o1'), 'picked_up');
select tests.logout();
select tests.login_as(tests.id('admin'));
select lives_ok(format('select public.admin_complete_order(%L)', tests.id('o1')), 'the admin closes a delivery the courier could not record');
select ok((select status = 'delivered' and delivered_at is not null from public.orders where id = tests.id('o1')), 'it counts as delivered');
select throws_ok(format('select public.cancel_order(%L)', tests.id('o1')), 'P0001', 'order_cannot_be_cancelled', 'a delivered order cannot be cancelled');
select tests.logout();
select is((select count(*)::int from public.order_events where order_id = tests.id('o1') and status = 'accepted'), 2, 'the history keeps both couriers'' turns');

insert into tests.ids values ('o2', tests.place_order());
select tests.login_as(tests.id('c1'));
select is((public.accept_order(tests.id('o2'))).track_token, null, 'accepting an order does not hand over the tracking code');
select is((public.advance_order(tests.id('o2'), 'picked_up')).track_token, null, 'nor does moving it on');
select tests.logout();
select tests.login_as(tests.id('shop_owner'));
select throws_ok(format('select public.cancel_order(%L)', tests.id('o2')), 'P0001', 'order_cannot_be_cancelled', 'the shop still cannot cancel after pick-up');
select tests.logout();
select tests.login_as(tests.id('admin'));
select lives_ok(format('select public.cancel_order(%L)', tests.id('o2')), 'the admin can');
select tests.logout();

-- ------------------------------------------ positions saved while offline
insert into tests.ids values ('o3', tests.place_order());
select tests.login_as(tests.id('c1'));
select public.accept_order(tests.id('o3'));
select tests.logout();
update public.orders set accepted_at = now() - interval '10 minutes' where id = tests.id('o3');
select tests.login_as(tests.id('c1'));
select is(public.save_my_locations(jsonb_build_array(
    jsonb_build_object('lat', 29.970, 'lng', 31.080, 'at', now() - interval '20 minutes'),
    jsonb_build_object('lat', 29.971, 'lng', 31.081, 'at', now() - interval '5 minutes'),
    jsonb_build_object('lat', 29.972, 'lng', 31.082, 'at', now() - interval '4 minutes 50 seconds'),
    jsonb_build_object('lat', 29.973, 'lng', 31.083, 'at', now() - interval '4 minutes'),
    jsonb_build_object('lat', 999, 'lng', 31.083, 'at', now() - interval '3 minutes'),
    jsonb_build_object('lat', 29.9, 'lng', 31.0, 'at', now() + interval '1 hour'),
    jsonb_build_object('lat', 'x', 'lng', 31.0, 'at', 'y'), '7'::jsonb)), 4, 'good points are taken, bad ones skipped');
select tests.logout();
select is((select count(*)::int from public.location_pings where order_id = tests.id('o3')), 2, 'the trail gets the points from while they had the order, one per 30 seconds');
select is((select recorded_at from public.location_pings where order_id = tests.id('o3') order by recorded_at limit 1), now() - interval '5 minutes', 'at the time they were taken');
select is((select extensions.st_astext(location::extensions.geometry) from public.courier_locations where courier_id = tests.id('c1')), 'POINT(31.083 29.973)', 'the last position is the newest point');
select tests.login_as(tests.id('c1'));
select public.update_my_location(31.09, 29.98);
select public.save_my_locations(jsonb_build_array(jsonb_build_object('lat', 29.971, 'lng', 31.081, 'at', now() - interval '2 minutes')));
select tests.logout();
select is((select extensions.st_astext(location::extensions.geometry) from public.courier_locations where courier_id = tests.id('c1')), 'POINT(31.09 29.98)', 'late points never move the courier back');
select tests.login_as(tests.id('shop_owner'));
select throws_ok($$ select public.save_my_locations('[]') $$, '42501', 'not_a_courier_account', 'only couriers send positions');
select tests.logout();
select tests.login_as(tests.id('c1'));
select throws_ok($$ select public.save_my_locations('{}') $$, '22023', 'invalid_location', 'the points must be a list');
select throws_ok($$ select public.save_my_locations((select jsonb_agg(1) from generate_series(1, 501))) $$, '22023', 'invalid_location', 'of at most 500');
select tests.logout();

-- ------------------------------------------------ the courier's day
select tests.login_as(tests.id('c2'));
select results_eq($$ select delivered, fees_egp from public.my_day_summary() $$, $$ values (1, 25::numeric) $$, 'a courier sees today''s trips and fees');
select tests.logout();
update public.orders set delivered_at = now() - interval '2 days' where id = tests.id('o1');
select tests.login_as(tests.id('c2'));
select results_eq($$ select delivered, fees_egp from public.my_day_summary() $$, $$ values (0, 0::numeric) $$, 'only today''s');
select tests.logout();
select tests.login_as(tests.id('c1'));
select results_eq($$ select delivered, fees_egp from public.my_day_summary() $$, $$ values (0, 0::numeric) $$, 'and only their own');
select tests.logout();

-- ------------------------------------------------- old trails
insert into public.location_pings (order_id, courier_id, location, recorded_at) values
  (tests.id('o3'), tests.id('c1'), 'SRID=4326;POINT(31 30)', now() - interval '91 days'),
  (tests.id('o3'), tests.id('c1'), 'SRID=4326;POINT(31 30)', now() - interval '89 days');
delete from public.courier_day_passes where courier_id = tests.id('c2');
select tests.login_as(tests.id('admin'));
select lives_ok(format('select public.record_day_pass(%L, 50)', tests.id('c2')), 'the admin records a day pass');
select tests.logout();
select is((select count(*)::int from public.location_pings where recorded_at < now() - interval '90 days'), 0, 'which also clears trails older than 90 days');
select is((select count(*)::int from public.location_pings where recorded_at < now() - interval '80 days'), 1, 'and keeps newer ones');

-- ------------------------------------------------- signed out
set local role anon;
select throws_ok($$ select public.save_my_locations('[]') $$, '42501', null, 'signed out: no positions');
select throws_ok($$ select * from public.my_day_summary() $$, '42501', null, 'no summary');
select throws_ok(format('select public.admin_complete_order(%L)', gen_random_uuid()), '42501', null, 'no closing orders');
reset role;

select * from finish();
rollback;
