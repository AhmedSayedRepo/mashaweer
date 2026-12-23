begin;
select plan(27);
select tests.seed_world();

select tests.login_as(tests.id('shop_owner'));
select lives_ok($$ select public.request_courier('شارع 12', '+201234567890', 30, 0, 'منى', '', 29.98, 31.09) $$, 'order placed');
select tests.logout();
insert into tests.ids select 'o', id from public.orders where dropoff_address = 'شارع 12';
create temp table tok as select track_token from public.orders where id = tests.id('o');
grant select on tok to public;

select is((select count(*)::int from public.order_eta(tests.id('o'))), 0, 'no estimate before a courier accepts');

select tests.login_as(tests.id('c1'));
select public.update_my_location(31.086, 29.977);
select lives_ok(format('select public.accept_order(%L)', tests.id('o')), 'courier accepts');
select tests.logout();

select is((select status::text from public.order_routes where order_id = tests.id('o')), 'accepted', 'accepting asks for the road');
select ok((select pickup_from < pickup_to and pickup_to < arrive_to and arrive_from < arrive_to and not traffic from public.order_eta(tests.id('o'))),
  'before any answer there is an estimate from the straight line');

-- The Edge Function's side
select is((select from_lat || ' ' || shop_lat || ' ' || customer_lat || ' ' || traffic_ok || ' ' || road_ok from public.claim_order_route(tests.id('o'))),
  '29.977 29.976 29.98 true true', 'the points are handed out');
select is((select count(*)::int from public.claim_order_route(tests.id('o'))), 0, 'and only once');
select is((select traffic_calls from public.route_usage), 1, 'the free share is counted');
select public.save_order_route(tests.id('o'), 'picked_up', 'traffic', null, 5);
select is((select answered_at from public.order_routes), null, 'an answer about another part of the trip is dropped');
select public.save_order_route(tests.id('o'), 'accepted', 'traffic', 100, 300);
select ok((select pickup_from = now() + interval '85 seconds' and pickup_to = now() + interval '185 seconds'
              and arrive_from = now() + interval '544 seconds' and arrive_to = now() + interval '920 seconds' and traffic
             from public.order_eta(tests.id('o'))), 'the estimate follows the answer: road, 4 minutes at the shop, road');

-- Who sees it
set local role anon;
select is((select count(*)::int from public.public_order_eta((select track_token from tok))), 1, 'the customer sees it with their link');
select is((select count(*)::int from public.public_order_eta('00000000000000000000000000000000')), 0, 'not with another link');
select throws_ok(format('select * from public.claim_order_route(%L)', tests.id('o')), '42501', null, 'points are not for the public');
select throws_ok('select * from public.order_routes', '42501', null, 'nor the table');
reset role;
select tests.login_as(tests.id('shop_owner'));
select is((select count(*)::int from public.shop_order_etas()), 1, 'the shop sees its order');
select tests.logout();
select tests.login_as(tests.id('shop2_owner'));
select is((select count(*)::int from public.shop_order_etas()), 0, 'another shop does not');
select tests.logout();

-- Asked again only after a while
update public.order_routes set asked_at = now() - interval '30 seconds', claimed_at = now() - interval '30 seconds';
select tests.login_as(tests.id('c1'));
select public.update_my_location(31.0855, 29.9765);
select tests.logout();
select is((select asked_at from public.order_routes), now() - interval '30 seconds', 'moving a moment later does not ask again');
update public.order_routes set asked_at = now() - interval '100 seconds', claimed_at = now() - interval '100 seconds';
select tests.login_as(tests.id('c1'));
select public.update_my_location(31.0851, 29.9761);
select tests.logout();
select is((select asked_at from public.order_routes), now(), 'later it does');
update public.route_usage set traffic_calls = 2300, day = (now() at time zone 'utc')::date;
select is((select traffic_ok from public.claim_order_route(tests.id('o'))), false, 'past the free share, no traffic');

-- Learning
update public.order_routes set first_at = now() - interval '400 seconds';
select tests.login_as(tests.id('c1'));
select public.advance_order(tests.id('o'), 'picked_up');
select tests.logout();
select is((select leg || ' ' || predicted_s || ' ' || actual_s from public.eta_samples), 'shop 100 400', 'picking up records how long it really took');
select ok((select answered_at is null and status = 'picked_up' from public.order_routes), 'and the next road is asked for');
select ok((select pickup_from is null and arrive_from is not null from public.order_eta(tests.id('o'))), 'on the way only the arrival is left');
select is(public.eta_pace('traffic'), 1.0::double precision, 'too few deliveries to learn from');

create temp table more as select tests.place_order() as id from generate_series(1, 8);
insert into public.eta_samples (order_id, leg, shop_id, source, hour, predicted_s, actual_s)
select o.id, 'customer', o.shop_id, 'traffic', extract(hour from now() at time zone 'Africa/Cairo'), 200, 300
  from public.orders o join more on more.id = o.id;
select is(public.eta_pace('traffic'), 1.5::double precision, 'eight deliveries change the pace');

-- Without the customer's pin
update public.orders set dropoff_location = (select location from public.shops where id = tests.id('shop')) where id = tests.id('o');
select is((select count(*)::int from public.order_eta(tests.id('o'))), 0, 'no pin, no arrival time');

select is((select count(*)::int from public.eta_samples where leg = 'customer' and order_id = tests.id('o')), 0, 'not delivered yet');
update public.orders set status = 'delivered', delivered_at = now() where id = tests.id('o');
select is((select count(*)::int from public.order_routes where order_id = tests.id('o')) + (select count(*)::int from public.eta_samples where order_id = tests.id('o') and leg = 'customer'),
  0, 'closed by someone else: nothing kept, nothing learned');

select * from finish();
rollback;
