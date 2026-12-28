begin;
select plan(8);
select tests.seed_world();

-- Two orders to the same door, both in the courier's hands, about 520 m away.
create temp table two as select tests.place_order() as a, tests.place_order() as b;
grant select on two to public;
select tests.login_as(tests.id('c1'));
select public.update_my_location(31.0924, 29.9770);
select public.accept_order((select a from two));
select public.accept_order((select b from two));
select public.advance_order((select a from two), 'picked_up');
select public.advance_order((select b from two), 'picked_up');
select tests.logout();
update public.orders set accepted_at = now() - interval '1 minute' where id = (select a from two);
update public.order_routes set answered_at = now(), source = 'traffic', to_customer_s = 132;

-- Seconds until the latest arrival: 285 is the road alone (132 * 1.25 + 120).
create function pg_temp.latest(p uuid) returns integer language sql as
  $$ select round(extract(epoch from e.arrive_to - now()))::integer from public.order_eta(p) e $$;

select is(pg_temp.latest((select a from two)), 285, 'the first order: the road alone');
select is(pg_temp.latest((select b from two)), 285, 'a second order to the same door adds nothing');

-- The earlier order goes about 1 km north: the way through it, and a stop there.
update public.orders set dropoff_location = 'SRID=4326;POINT(31.0870 29.9860)' where id = (select a from two);
select ok(pg_temp.latest((select b from two)) between 795 and 830, 'another door adds the way through it, not a fixed time');

-- The road to the earlier door is far longer than the straight line says.
update public.order_routes set to_customer_s = 600 where order_id = (select a from two);
select ok(pg_temp.latest((select b from two)) between 1110 and 1145, 'the road to the earlier door counts');

-- A little further down the same street: only the stop and the few metres.
update public.orders set dropoff_location = 'SRID=4326;POINT(31.0851 29.9770)' where id = (select a from two);
update public.order_routes set to_customer_s = 180 where order_id = (select a from two);
select ok(pg_temp.latest((select b from two)) between 500 and 560, 'a near door adds a few minutes');

-- Nobody knows where an order without a pin goes.
update public.orders set dropoff_location = (select location from public.shops where id = tests.id('shop'))
 where id = (select a from two);
select is(pg_temp.latest((select b from two)), 885, 'no pin on the earlier order: ten minutes as before');

-- Same door, but still waiting at another shop.
update public.orders set dropoff_location = 'SRID=4326;POINT(31.0870 29.9770)', status = 'accepted', picked_up_at = null,
       shop_id = tests.id('shop2')
 where id = (select a from two);
select ok(pg_temp.latest((select b from two)) > 285 + 240, 'an order still at another shop adds the trip there');

set local role anon;
select throws_ok(format('select public.eta_earlier_s(%L, 0)', (select b from two)), '42501', null, 'not for the public');
reset role;

select * from finish();
rollback;
