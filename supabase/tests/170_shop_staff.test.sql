begin;
select plan(52);
select tests.seed_world();
insert into tests.ids values ('emp', tests.create_user('+201000000021', 'shop')), ('stranger', tests.create_user('+201000000022', 'shop'));
create temp table o (name text primary key, id uuid);
grant all on o to public;

-- ------------------------------------------------ inviting
select tests.login_as(tests.id('shop_owner'));
select lives_ok($$ select public.add_shop_staff('+201000000021', '  سارة ') $$, 'the owner adds an employee by phone');
select throws_ok($$ select public.add_shop_staff('201000000021', 'سارة') $$, 'P0001', 'staff_exists', 'not twice');
select throws_ok($$ select public.add_shop_staff('+201000000002', 'أنا') $$, 'P0001', 'staff_exists', 'nor themselves');
select throws_ok($$ select public.add_shop_staff('12345', 'سارة') $$, 'P0001', 'invalid_staff', 'a wrong number is refused');
select throws_ok($$ select public.add_shop_staff('+201000000023', '  ') $$, 'P0001', 'invalid_staff', 'and so is an empty name');
select throws_ok($$ insert into public.shop_staff (shop_id, phone, name) values (tests.id('shop2'), '201000000009', 'x') $$,
  '42501', null, 'nobody writes to the table directly');
select results_eq('select name, phone, user_id from public.shop_staff',
  $$ values ('سارة', '201000000021', null::uuid) $$, 'the owner sees the invitation, not used yet');

select tests.login_as(tests.id('shop2_owner'));
select is_empty('select * from public.shop_staff', 'another shop does not see it');
select tests.login_as(tests.id('stranger'));
select is_empty('select * from public.my_shop_invites()', 'nor does another number');
select throws_ok(format('select public.accept_shop_invite(%L)', (select id from public.shop_staff)), 'P0002', 'invite_not_found', 'or use it');
select throws_ok($$ select public.add_shop_staff('+201000000024', 'حد') $$, '42501', 'not_a_shop_account', 'someone without a shop adds nobody');

-- ------------------------------------------------ joining
select tests.login_as(tests.id('emp'));
select is(public.my_shop_id(), null, 'being invited gives nothing');
select throws_ok('select * from public.shop_board()', '42501', 'not_a_shop_account', 'no orders before joining');
select results_eq('select shop_name from public.my_shop_invites()', $$ values ('صيدلية الهرم') $$, 'the employee sees who invited them');
select lives_ok('select public.accept_shop_invite((select id from public.my_shop_invites()))', 'and joins');
select is(public.my_shop_id(), tests.id('shop'), 'now it is their shop');
select is_empty('select * from public.my_shop_invites()', 'the invitation is used up');
select results_eq('select id from public.my_shop()', $$ values (tests.id('shop')) $$, 'the app loads the shop');
select is((select ends_on from public.my_shop_subscription()), public.cairo_today() + 25, 'and until when it is paid');
select throws_ok(format('select public.register_shop(%L, %L, 31.08, 29.97, %L, %L)', 'محل', 'other', 'شارع', tests.id('zone')),
  'P0001', 'already_in_a_shop', 'an employee does not register a shop of their own');

-- ------------------------------------------------ working
select tests.logout();
insert into public.push_tokens (token, user_id) values ('ExponentPushToken[own]', tests.id('shop_owner')), ('ExponentPushToken[emp]', tests.id('emp'));
select set_eq(format('select unnest(public.shop_push_tokens(%L))', tests.id('shop')),
  array['ExponentPushToken[own]', 'ExponentPushToken[emp]'], 'both are told about the orders');

select tests.login_as(tests.id('emp'));
insert into o select 'a', id from public.request_courier('شارع 5', '+201234567890', 25);
select tests.logout();
select is((select shop_id from public.orders), tests.id('shop'), 'an employee orders a courier for the shop');
insert into o select 'b', tests.place_order('shop_owner');
select tests.login_as(tests.id('emp'));
select is((select count(*)::integer from public.shop_board()), 2, 'and sees the owner''s orders too');
select is((select count(*)::integer from public.orders), 2, 'live as well');
select is((select count(*)::integer from public.order_contacts), 2, 'with the customers'' numbers');
select is((select count(*)::integer from public.shop_customers), 1, 'and the customer book');
select isnt_empty(format('select * from public.shop_order_map(%L)', (select id from o where name = 'b')), 'the map');
select lives_ok(format('select public.shop_order_share(%L)', (select id from o where name = 'b')), 'the tracking link');
select lives_ok(format('select public.cancel_order(%L)', (select id from o where name = 'b')), 'and may cancel');
select lives_ok(format('select public.open_ticket(%L, %L, %L)', 'complaint', 'اتأخر', (select id from o where name = 'a')), 'or complain');
select tests.login_as(tests.id('c1'));
select lives_ok(format('select public.accept_order(%L)', (select id from o where name = 'a')), 'a courier takes it');
select public.update_my_location(31.09, 29.98);
select public.advance_order((select id from o where name = 'a'), 'picked_up');
select tests.login_as(tests.id('emp'));
select isnt_empty('select * from public.courier_locations', 'the employee follows the courier');
select isnt_empty('select * from public.couriers', 'and sees who it is');
select tests.login_as(tests.id('c1'));
select public.advance_order((select id from o where name = 'a'), 'delivered');
select tests.login_as(tests.id('emp'));
select lives_ok(format('select public.rate_courier(%L, 5)', (select id from o where name = 'a')), 'and rates them');
select isnt_empty('select * from public.courier_ratings', 'the rating is there');

-- ------------------------------------------------ what stays with the owner
select is_empty('select * from public.subscriptions', 'an employee does not see what the shop pays');
select is_empty('select * from public.shop_month_summary()', 'nor the months');
select throws_ok($$ select public.add_shop_staff('+201000000024', 'حد') $$, '42501', 'not_a_shop_account', 'nor adds people');
select tests.login_as(tests.id('stranger'));
select is_empty('select id from public.orders union all select id from public.shop_customers', 'a stranger still sees nothing');
select throws_ok(format('select public.admin_shop_customer_count(%L)', tests.id('shop')), '42501', 'admin_only', 'nor how many customers there are');
select tests.login_as(tests.id('admin'));
select is(public.admin_shop_customer_count(tests.id('shop')), 1, 'the admin sees how many customers the shop saved');
select is_empty('select * from public.shop_customers', 'but not who they are');
select is((select count(*)::integer from public.shop_staff), 1, 'the admin sees the employees');
select throws_ok(format('select public.admin_set_user_role(%L, %L)', tests.id('emp'), 'courier'), 'P0001', 'account_has_records',
  'and does not turn one into a courier');

-- ------------------------------------------------ leaving
select tests.login_as(tests.id('stranger'));
select throws_ok(format('select public.remove_shop_staff(%L)', (select id from public.shop_staff)), 'P0002', 'staff_not_found', 'a stranger removes nobody');
select tests.login_as(tests.id('shop_owner'));
select lives_ok('select public.remove_shop_staff((select id from public.shop_staff))', 'the owner removes the employee');
select tests.login_as(tests.id('emp'));
select is_empty('select id from public.orders union all select id from public.shop_customers', 'who sees nothing from then on');
select throws_ok('select * from public.shop_board()', '42501', 'not_a_shop_account', 'and can do nothing');

-- ------------------------------------------------ limits, and erasing
select tests.login_as(tests.id('shop_owner'));
select public.add_shop_staff('+2010000001' || lpad(n::text, 2, '0'), 'موظف') from generate_series(1, 9) n;
select public.add_shop_staff('+201000000021', 'سارة');
select throws_ok($$ select public.add_shop_staff('+201000000199', 'زيادة') $$, 'P0001', 'too_many_staff', 'ten at most');
select tests.login_as(tests.id('emp'));
select public.accept_shop_invite((select id from public.my_shop_invites()));
select lives_ok('select public.remove_shop_staff((select id from public.shop_staff))', 'an employee may leave by themselves');
select tests.login_as(tests.id('shop_owner'));
select public.add_shop_staff('+201000000021', 'سارة');
select tests.login_as(tests.id('admin'));
select lives_ok(format('select public.admin_erase_user(%L)', tests.id('emp')), 'erasing a person');
select is((select count(*)::integer from public.shop_staff where phone = '201000000021'), 0, 'removes their name and number from the shop');
select * from finish();
rollback;
