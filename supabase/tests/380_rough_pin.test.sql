begin;
select plan(13);
select tests.seed_world();

create function tests.the_order() returns public.orders language sql security definer as $$ select * from public.orders order by requested_at desc limit 1 $$;
create function tests.link() returns text language sql security definer as $$ select token from public.location_requests limit 1 $$;
grant execute on all functions in schema tests to public;

select tests.login_as(tests.id('shop_owner'));
select * from public.request_customer_location('+201222222222') \g /dev/null
select ok((select dropoff_rough from public.request_courier('شارع 10، عمارة 4', '+201222222222', 30, 90, 'منى', 'رن الجرس', 29.97, 31.08, true)), 'an order with a rough pin');
select is((select address || '|' || coalesce(lat::text, 'none') from public.shop_customers where phone = '+201222222222'), 'شارع 10، عمارة 4|none', 'the book keeps the address, and no point');
select tests.logout();

select tests.login_as(tests.id('c1'));
select is((select note from public.courier_board()), 'رن الجرس', 'offered: the note as written');
select lives_ok($$ select public.accept_order((select id from public.courier_board())) $$, 'the courier takes it');
select is((select dropoff_lat || ',' || dropoff_lng from public.courier_board()), '29.97,31.08', 'and gets the point');
select ok((select note like '%تقريبي%رن الجرس' from public.courier_board()), 'with a word that it is rough');
select tests.logout();

set local role anon;
select ok((select dropoff_lat = shop_lat and dropoff_lng = shop_lng from public.public_order_track((tests.the_order()).track_token)), 'the customer sees no pin');
select lives_ok($$ select public.share_my_location(tests.link(), 29.982, 31.092) $$, 'and shares the door');
select is((select dropoff_lat || ',' || dropoff_lng from public.public_order_track((tests.the_order()).track_token)), '29.982,31.092', 'which takes its place');
reset role;
select ok(not (tests.the_order()).dropoff_rough, 'it is not rough any more');
select tests.login_as(tests.id('c1'));
select is((select note from public.courier_board()), 'رن الجرس', 'and the courier is not told so');
select tests.logout();

select tests.login_as(tests.id('shop_owner'));
select ok(not (select dropoff_rough from public.request_courier('شارع 10', '+201222222223', 30, 90, '', '', null, null, true)), 'no pin is not a rough one');
select ok(not (select dropoff_rough from public.request_courier('شارع 10', '+201222222224', 30, 90, '', '', 29.97, 31.08)), 'an app that says nothing put it by hand');

select * from finish();
rollback;
