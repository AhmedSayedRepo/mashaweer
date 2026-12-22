begin;
select plan(39);
select tests.seed_world();

create function tests.link(p_phone text) returns text language sql security definer as $$
  select token from public.location_requests where phone = p_phone order by created_at desc, answered_at desc nulls first limit 1 $$;
create function tests.drop_point(p_phone text) returns text language sql security definer as $$
  select round(extensions.st_y(o.dropoff_location::extensions.geometry)::numeric, 4) || ',' || round(extensions.st_x(o.dropoff_location::extensions.geometry)::numeric, 4)
    from public.orders o join public.order_contacts c on c.order_id = o.id where c.customer_phone = p_phone
   order by o.requested_at desc limit 1 $$;
create function tests.track(p_phone text) returns text language sql security definer as $$
  select o.track_token from public.orders o join public.order_contacts c on c.order_id = o.id where c.customer_phone = p_phone limit 1 $$;
grant execute on all functions in schema tests to public;

-- ---------------------------------------------- asking
select tests.login_as(tests.id('c1'));
select throws_ok($$ select * from public.request_customer_location('+201234567890') $$, '42501', 'not_a_shop_account', 'a courier cannot ask');
select tests.logout();
select tests.login_as(tests.id('shop_owner'));
select throws_ok($$ select * from public.request_customer_location('0123') $$, 'P0001', 'invalid_customer', 'the number must be right');
select is((select shop_name from public.request_customer_location('+201234567890')), 'صيدلية الهرم', 'the shop gets a link');
select is((select token from public.request_customer_location('+201234567890')), tests.link('+201234567890'), 'asking again gives the same link');
select is((select count(*)::int from public.location_requests), 1, 'and makes no second one');
select throws_ok($$ insert into public.location_requests (shop_id, phone) values (tests.id('shop'), '+201000000099') $$, '42501', null, 'no direct inserts');
select tests.logout();

-- ---------------------------------------------- who can see it
select tests.login_as(tests.id('shop2_owner'));
select is((select count(*)::int from public.location_requests), 0, 'another shop sees none');
select tests.logout();
select tests.login_as(tests.id('c1'));
select is((select count(*)::int from public.location_requests), 0, 'a courier sees none');
select tests.logout();
select tests.login_as(tests.id('admin'));
select is((select count(*)::int from public.location_requests), 0, 'nor does the admin');
select tests.logout();
set local role anon;
select throws_ok($$ select * from public.location_requests $$, '42501', null, 'nor a stranger');
select throws_ok($$ select public.order_has_no_pin(gen_random_uuid()) $$, '42501', null, 'the helper is internal');

-- ---------------------------------------------- answering, before there is an order
select is((select shop_name || '|' || answered from public.public_location_request(tests.link('+201234567890'))), 'صيدلية الهرم|false', 'the page says who asks');
select is((select count(*)::int from public.public_location_request('x')), 0, 'a wrong link says nothing');
select throws_ok($$ select public.share_my_location(tests.link('+201234567890'), 48.85, 2.35) $$, 'P0001', 'invalid_location', 'a point outside Egypt is refused');
select throws_ok($$ select public.share_my_location(repeat('a', 32), 29.98, 31.09) $$, 'P0002', 'location_link_finished', 'a wrong link is refused');
select throws_ok($$ select public.share_my_location(null, 29.98, 31.09) $$, 'P0002', 'location_link_finished', 'and an empty one');
select lives_ok($$ select public.share_my_location(tests.link('+201234567890'), 29.98, 31.09) $$, 'the customer shares');
select throws_ok($$ select public.share_my_location(tests.link('+201234567890'), 29.99, 31.09) $$, 'P0002', 'location_link_finished', 'only once');
select ok((select answered from public.public_location_request(tests.link('+201234567890'))), 'the page knows it was answered');
reset role;
select tests.login_as(tests.id('shop_owner'));
select is((select lat || ',' || lng from public.location_requests), '29.98,31.09', 'the shop gets the point');
select is((select lat || ',' || lng || '|' || orders_count from public.shop_customers where phone = '+201234567890'), '29.98,31.09|0', 'saved in the book');

-- ---------------------------------------------- an order made first
select lives_ok($$ select * from public.request_customer_location('+201111111111') $$, 'a link for someone else');
select lives_ok($$ select public.request_courier('شارع 9', '+201111111111', 30) $$, 'the order goes out without waiting');
select tests.logout();
set local role anon;
select lives_ok($$ select public.share_my_location(tests.link('+201111111111'), 29.981, 31.091) $$, 'then the customer answers');
reset role;
select is(tests.drop_point('+201111111111'), '29.9810,31.0910', 'the order gets the door');

-- ---------------------------------------------- which courier sees the door
select tests.login_as(tests.id('c1'));
select is((select count(*)::int || '|' || count(dropoff_lat)::int from public.courier_board()), '1|0', 'offered: the address without the point');
select throws_ok($$ select dropoff_location from public.orders $$, '42501', null, 'nor from the table');
select lives_ok($$ select public.accept_order((select id from public.courier_board())) $$, 'the courier takes it');
select is((select dropoff_lat || ',' || dropoff_lng from public.courier_board()), '29.981,31.091', 'and gets the point');
select tests.logout();

-- ---------------------------------------------- never over the shop's own pin
select tests.login_as(tests.id('shop_owner'));
select * from public.request_customer_location('+201222222222') \g /dev/null
select public.request_courier('شارع 10', '+201222222222', 30, 0, '', '', 29.97, 31.08) \g /dev/null
select tests.logout();
set local role anon;
select public.share_my_location(tests.link('+201222222222'), 29.982, 31.092) \g /dev/null
select ok((select answered from public.public_location_request(tests.track('+201222222222'))), 'a tracked order with a pin asks for nothing');
select throws_ok($$ select public.share_my_location(tests.track('+201222222222'), 29.99, 31.09) $$, 'P0002', 'location_link_finished', 'and takes nothing');
reset role;
select is(tests.drop_point('+201222222222'), '29.9700,31.0800', 'the shop''s pin stays');

-- ---------------------------------------------- from the tracking link
select tests.login_as(tests.id('shop_owner'));
select public.request_courier('شارع 11', '+201555555555', 30) \g /dev/null
select tests.logout();
set local role anon;
select lives_ok($$ select public.share_my_location(tests.track('+201555555555'), 29.983, 31.093) $$, 'the tracking link works when there is no pin');
select throws_ok($$ select public.share_my_location(tests.track('+201555555555'), 29.99, 31.09) $$, 'P0002', 'location_link_finished', 'once');
reset role;
select is(tests.drop_point('+201555555555'), '29.9830,31.0930', 'and moves the order');

-- ---------------------------------------------- time and forgetting
select tests.login_as(tests.id('shop_owner'));
select * from public.request_customer_location('+201000000077') \g /dev/null
select tests.logout();
update public.location_requests set created_at = now() - interval '25 hours' where phone = '+201000000077';
set local role anon;
select throws_ok($$ select public.share_my_location(tests.link('+201000000077'), 29.98, 31.09) $$, 'P0002', 'location_link_finished', 'a day later the link is over');
reset role;
delete from public.shop_customers where phone = '+201234567890';
select is((select count(*)::int from public.location_requests where phone = '+201234567890'), 0, 'deleting a customer deletes their links');
update public.orders set status = 'cancelled', cancelled_at = now();
select tests.login_as(tests.id('admin'));
select lives_ok($$ select public.admin_erase_user(tests.id('shop_owner')) $$, 'erasing the shop');
select tests.logout();
select is((select count(*)::int from public.location_requests), 0, 'erases every link');

select * from finish();
rollback;
