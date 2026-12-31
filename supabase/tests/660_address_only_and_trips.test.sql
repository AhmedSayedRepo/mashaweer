begin;
select no_plan();
select tests.seed_world();
update public.app_settings set value = '0' where key = 'customer_messages';
update public.app_settings set value = '1500' where key = 'trip_range_m';
update public.app_settings set value = '40' where key = 'delivery_sla_min';
create temp table o (name text primary key, id uuid);
grant all on o to public;

-- ------------------------------------------------ the address is enough
select tests.login_as(tests.id('shop_owner'));
insert into o select 'a', id from public.request_courier('317 و', '', null, null, '', '', 29.977, 31.087);
select ok((select value_unknown and order_value_egp = 0 from public.orders where id = (select id from o where name = 'a')),
  'no value written is not zero to collect');
select is((select delivery_fee_egp from public.orders where id = (select id from o where name = 'a')), 25.00, 'the fixed fee');
select is((select customer_phone from public.order_contacts where order_id = (select id from o where name = 'a')), '', 'no number');
select is((select count(*)::int from public.shop_customers), 0, 'and no customer in the book yet');
select throws_ok($$ select public.request_customer_location('+201234567890') $$, 'P0001', 'customer_messages_off', 'no link to a customer');
select is_empty(format('select * from public.shop_order_share(%L)', (select id from o where name = 'a')), 'nothing to share');
select tests.logout();

-- ------------------------------------------------ the receipt on the courier's phone
insert into public.receipt_readers (key_hash, seen_at) values (encode(sha256(convert_to('reader', 'UTF8')), 'hex'), now());
select tests.login_as(tests.id('c2'));
select throws_ok(format('select public.courier_read_receipt(%L, %L)', (select id from o where name = 'a'), '/9j/AAAA'),
  'P0002', 'order_not_found', 'only the courier who carries it');
select tests.login_as(tests.id('c1'));
select public.accept_order((select id from o where name = 'a'));
insert into o select 'read', public.courier_read_receipt((select id from o where name = 'a'), '/9j/AAAA');
select tests.logout();
select id from public.take_receipt('reader') \g /dev/null
select public.finish_receipt('reader', (select id from o where name = 'read'), 'العنوان: 111 شارع جاردينيا');
select tests.login_as(tests.id('shop_owner'));
select is_empty(format('select * from public.receipt_read(%L)', (select id from o where name = 'read')), 'the shop doesn''t read the courier''s photo');
select tests.login_as(tests.id('c1'));
select is((select state from public.receipt_read((select id from o where name = 'read'))), 'done', 'the courier does');
select is(public.courier_fill_from_receipt((select id from o where name = 'read'), 'سارة', '+201234567894', '111 شارع جاردينيا، الدور 5', 150),
  array['name', 'phone', 'address', 'value'], 'all of it goes on the order');
select throws_ok(format('select public.courier_fill_from_receipt(%L)', (select id from o where name = 'read')),
  'P0002', 'receipt_read_not_found', 'once');
select tests.login_as(tests.id('shop_owner'));
select results_eq($$ select dropoff_address, customer_name, customer_phone, order_value_egp from public.shop_board() where id = (select id from o where name = 'a') $$,
  $$ values ('111 شارع جاردينيا، الدور 5', 'سارة', '+201234567894', 150.00) $$, 'the shop sees what the receipt says');
select is((select shop_address from public.orders where id = (select id from o where name = 'a')), '317 و', 'and what it wrote is kept');
select results_eq('select name, phone, address, orders_count from public.shop_customers',
  $$ values ('سارة', '+201234567894', '111 شارع جاردينيا، الدور 5', 1) $$, 'the customer is saved, as if the shop had written them');
select tests.logout();

-- ------------------------------------------------ near enough, and in time
select tests.login_as(tests.id('shop_owner'));
insert into o select 'near', id from public.request_courier('شارع 1', '', 25, 0, '', '', 29.978, 31.088);
insert into o select 'far', id from public.request_courier('شارع 2', '', 25, 0, '', '', 29.977, 31.120);
insert into o select 'late', id from public.request_courier('شارع 3', '', 25, 0, '', '', 29.977, 31.0875);
select tests.logout();
update public.orders set offered_to = null, offered_until = null;
update public.orders set requested_at = now() - interval '39 minutes' where id = (select id from o where name = 'late');
select tests.login_as(tests.id('c1'));
select throws_ok(format('select public.accept_order(%L)', (select id from o where name = 'far')), 'P0001', 'order_out_of_range', 'too far from the door in hand');
select throws_ok(format('select public.accept_order(%L)', (select id from o where name = 'late')), 'P0001', 'trip_too_long', 'it would arrive after 40 minutes');
select lives_ok(format('select public.accept_order(%L)', (select id from o where name = 'near')), 'a near one joins the trip');
select tests.login_as(tests.id('c2'));
select lives_ok(format('select public.accept_order(%L)', (select id from o where name = 'late')), 'alone, a late order is still taken');
select tests.logout();

-- ------------------------------------------------ a restaurant's order goes alone
update public.shops set is_restaurant = true where id = tests.id('shop2');
select tests.login_as(tests.id('shop2_owner'));
insert into o select 'food', id from public.request_courier('شارع 4', '', 25, 0, '', '', 29.979, 31.089);
select tests.logout();
update public.orders set offered_to = null, offered_until = null;
select tests.login_as(tests.id('c1'));
select throws_ok(format('select public.accept_order(%L)', (select id from o where name = 'food')), 'P0001', 'restaurant_order_alone', 'not beside others');
select tests.logout();
update public.courier_locations set updated_at = now() - interval '1 hour';
select tests.login_as(tests.id('cfar'));
select lives_ok(format('select public.accept_order(%L)', (select id from o where name = 'food')), 'alone');
select throws_ok(format('select public.accept_order(%L)', (select id from o where name = 'far')), 'P0001', 'restaurant_order_alone', 'and nothing beside it');
select tests.logout();

-- ------------------------------------------------ the fee
select tests.login_as(tests.id('c1'));
select throws_ok($$ select public.admin_save_delivery_rules(true, 25, 30, 4250, 10, 40, 1500) $$, '42501', 'admin_only', 'the admin''s to set');
select tests.login_as(tests.id('admin'));
select lives_ok($$ select public.admin_save_delivery_rules(true, 25, 30, 4250, 10, 40, 1500) $$, 'by distance');
select tests.login_as(tests.id('shop_owner'));
select results_eq('select how, fee from public.delivery_fee_quote(29.976, 31.129)', $$ values ('distance', 30::numeric) $$, 'the whole length is the full fee');
select results_eq('select fee from public.delivery_fee_quote(29.9765, 31.0852)', $$ values (10::numeric) $$, 'never under the minimum');
select results_eq('select how, fee from public.delivery_fee_quote()', $$ values ('fixed', 25::numeric) $$, 'a door nobody knows costs the fixed sum');
select tests.login_as(tests.id('shop2_owner'));
select results_eq('select how, fee from public.delivery_fee_quote(29.976, 31.129)', $$ values ('restaurant', 40::numeric) $$, 'a restaurant has its own');
select tests.logout();

select * from finish();
rollback;
