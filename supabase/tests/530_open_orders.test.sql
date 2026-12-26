begin;
select plan(35);
select tests.seed_world();

-- What would be sent, instead of the network.
create temp table sent (tokens text[], title text, body text, data jsonb);
grant all on sent to public;
create or replace function public.send_push(p_tokens text[], p_title text, p_body text, p_data jsonb) returns void
language plpgsql security definer as $$
begin
  if cardinality(p_tokens) > 0 then insert into pg_temp.sent values (p_tokens, p_title, p_body, p_data); end if;
end $$;
create function tests.at(p_courier text, p_lng float, p_lat float) returns void language sql security definer as $$
  insert into public.courier_locations (courier_id, location) values
    (tests.id(p_courier), extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography)
  on conflict (courier_id) do update set location = excluded.location, updated_at = now()
$$;
insert into public.push_tokens (token, user_id) values ('c1', tests.id('c1')), ('c2', tests.id('c2')), ('cfar', tests.id('cfar'));
select is(public.setting_int('dispatch_widen_after_s'), 120, 'two minutes');

select tests.at('c1', 31.0950, 29.9760);   -- ~1 km
select tests.at('c2', 31.1270, 29.9760);   -- ~4 km
select tests.at('cfar', 31.1680, 29.9760); -- ~8 km
insert into tests.ids values ('o', tests.place_order());

-- ------------------------------------------------ while one courier has the offer
select tests.login_as(tests.id('c1'));
select results_eq('select id, dropoff_address, note, customer_name, customer_phone, dropoff_lat, delivery_fee_egp, order_value_egp from public.courier_board()',
  $$ values (tests.id('o'), 'حدائق الأهرام · حوالي 0.5 كم من المحل', null::text, null::text, null::text, null::double precision, 25::numeric, 300::numeric) $$,
  'the courier who is asked sees the area and what it pays');
select ok((select offer_until > now() from public.courier_board()), 'and that it is theirs for now');
select is((select count(*)::int from public.orders), 0, 'the row itself is closed to them');
select is((select count(*)::int from public.order_events), 0, 'and its history');
select is((select count(*)::int from public.order_contacts), 0, 'and the customer');
select is((select count(*)::int from public.shops), 0, 'and the shop''s row');
select tests.login_as(tests.id('c2'));
select is_empty('select 1 from public.courier_board()', 'nobody else sees it yet');
select throws_ok(format('select public.accept_order(%L)', tests.id('o')), 'P0001', 'offer_passed', 'or can take it');
select tests.logout();
select is((select data from sent where tokens = array['c1']), jsonb_build_object('order_id', tests.id('o'), 'status', 'requested'), 'the notification has no address');
select ok((select body not like '%شارع%' and title not like '%شارع%' from sent where tokens = array['c1']), 'in its words either');

-- ------------------------------------------------ two minutes later
truncate sent;
update public.orders set requested_at = now() - interval '119 seconds', offered_until = now() + interval '20 seconds' where id = tests.id('o');
select is(public.widen_dispatch(), 0, 'not before the two minutes');
update public.orders set requested_at = now() - interval '120 seconds' where id = tests.id('o');
select tests.login_as(tests.id('c2'));
select isnt_empty('select 1 from public.courier_board()', 'then every courier around sees it, whoever has the offer');
select is((select dropoff_address from public.courier_board()), 'حدائق الأهرام · حوالي 0.5 كم من المحل', 'the area only');
select tests.login_as(tests.id('c1'));
select is((select offer_until from public.courier_board()), null, 'it is not one courier''s any more');
select tests.login_as(tests.id('cfar'));
select is_empty('select 1 from public.courier_board()', 'one too far away does not');
select throws_ok(format('select public.accept_order(%L)', tests.id('o')), 'P0001', 'order_too_far', 'nor takes it');
select tests.logout();
select is(public.widen_dispatch(), 1, 'the job opens it');
select results_eq('select tokens from sent', $$ values (array['c2']) $$, 'and tells those who did not have it alone');
select results_eq(format('select offered_to, offered_until, widened_at from public.orders where id = %L', tests.id('o')),
  $$ values (null::uuid, null::timestamptz, now()) $$, 'the offer is over');
select is(public.widen_dispatch() + public.advance_offers(), 0, 'once');

-- ------------------------------------------------ only for a courier who works today
select tests.logout();
update public.couriers set is_available = false where id = tests.id('c2');
select tests.login_as(tests.id('c2'));
select is_empty('select 1 from public.courier_board()', 'off shift: no open orders');
select tests.logout();
update public.couriers set is_available = true where id = tests.id('c2');
delete from public.courier_day_passes where courier_id = tests.id('c2');
select tests.login_as(tests.id('c2'));
select is_empty('select 1 from public.courier_board()', 'nor before the day is paid');
select tests.logout();
insert into public.courier_day_passes (courier_id, pass_date, amount_egp) values (tests.id('c2'), public.cairo_today(), 50);

-- ------------------------------------------------ taking it
select tests.login_as(tests.id('c2'));
select is((public.accept_order(tests.id('o'))).dropoff_address, 'شارع 5، عمارة 12، الدور 3', 'whoever takes it gets the address');
select results_eq('select dropoff_address, note, customer_phone, dropoff_lat from public.courier_board()',
  $$ values ('شارع 5، عمارة 12، الدور 3', 'اتصل قبل ما توصل', '+201234567890', 29.977::double precision) $$, 'and the rest');
select is((select dropoff_address from public.orders), 'شارع 5، عمارة 12، الدور 3', 'from the table too');
select tests.logout();
update public.couriers set is_available = false where id = tests.id('c2');
select tests.login_as(tests.id('c2'));
select isnt_empty('select 1 from public.courier_board()', 'an order in hand stays on the board whatever the shift says');
select tests.logout();

-- ------------------------------------------------ an order without the customer's point, and a far one
select tests.login_as(tests.id('shop_owner'));
select public.request_courier('شارع 20', '+201234567891', 30) \g /dev/null
select tests.logout();
select is((select public.order_area(o.zone_id, s.location, o.dropoff_location) from public.orders o join public.shops s on s.id = o.shop_id where o.dropoff_address = 'شارع 20'),
  'حدائق الأهرام', 'no point: the zone');
select is(public.order_area(tests.id('zone'), 'SRID=4326;POINT(31.0850 29.9760)', 'SRID=4326;POINT(31.1015 29.9760)'),
  'حدائق الأهرام · حوالي 1.5 كم من المحل', 'to the nearest half kilometre');

-- ------------------------------------------------ an offer that ends when the time is already over
truncate sent;
insert into tests.ids select 'late', id from public.orders where dropoff_address = 'شارع 20';
update public.orders set offered_to = tests.id('c1'), offer_tried = array[tests.id('c1'), tests.id('c2'), tests.id('cfar')],
  offered_until = now(), requested_at = now() - interval '130 seconds' where id = tests.id('late');
select is(public.advance_offers(), 1, 'the last offer ends');
select is((select widened_at from public.orders where id = tests.id('late')), now(), 'so the order is as open as it gets');
select is(public.widen_dispatch(), 0, 'and nobody is told twice');

-- ------------------------------------------------ ten in hand
insert into tests.ids select 'x' || n, tests.place_order() from generate_series(1, 11) n;
update public.orders set status = 'accepted', courier_id = tests.id('c1'), accepted_at = now(), offered_to = null, offered_until = null
 where id in (select id from tests.ids where name in ('x1', 'x2', 'x3', 'x4', 'x5', 'x6', 'x7', 'x8', 'x9'));
update public.orders set offered_to = null, offered_until = null where status = 'requested';
select tests.login_as(tests.id('c1'));
select lives_ok(format('select public.accept_order(%L)', tests.id('x10')), 'the tenth order');
select throws_ok(format('select public.accept_order(%L)', tests.id('x11')), 'P0001', 'too_many_orders', 'and no more until one is delivered');
select tests.logout();
select ok(not has_function_privilege('authenticated', 'public.order_area(uuid, extensions.geography, extensions.geography)', 'execute'), 'the helpers are internal');

select * from finish();
rollback;
