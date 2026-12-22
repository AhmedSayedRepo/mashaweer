begin;
select no_plan();
select tests.seed_world();
create temp table v (name text primary key, id uuid);
grant all on v to public;

-- ------------------------------------------------ only an admin
select tests.login_as(tests.id('c1'));
select throws_ok(format('select public.admin_add_account(%L, %L, %L, %L)', 'courier', '+201000000031', 'x', tests.id('zone')), '42501', 'admin_only', 'a courier adds nobody');
select throws_ok(format('select public.admin_save_courier(%L, %L, %L, %L, %L)', tests.id('c1'), 'x', '+201000000011', 'x', tests.id('zone')), '42501', 'admin_only', 'nor edits themselves this way');
select throws_ok(format('select public.admin_save_shop(%L, %L, %L, %L, %L, %L)', tests.id('shop'), 'x', '+201000000002', 'x', 'x', tests.id('zone')), '42501', 'admin_only', 'nor a shop');
select throws_ok(format('select public.admin_delete_zone(%L)', tests.id('zone')), '42501', 'admin_only', 'nor deletes a zone');
select throws_ok(format('select public.admin_delete_payment(%L, %L)', 'day_pass', (select id from public.courier_day_passes limit 1)), '42501', 'admin_only', 'nor a payment');
select throws_ok(format('select public.admin_delete_invite(%L)', gen_random_uuid()), '42501', 'admin_only', 'nor an added account');
select throws_ok($$ select public.change_login_phone(tests.id('c2'), '201000000099') $$, '42501', null, 'the helper is not callable');
select is_empty('select * from public.account_invites', 'and sees no added accounts');
select throws_ok($$ insert into public.account_invites (role, phone, name) values ('courier', '201000000031', 'x') $$, '42501', null, 'or writes one');

-- ------------------------------------------------ adding a courier who never signed in
select tests.login_as(tests.id('admin'));
select throws_ok(format('select public.admin_add_account(%L, %L, %L, %L)', 'admin', '+201000000031', 'x', tests.id('zone')), 'P0001', 'invalid_account', 'nobody becomes an admin this way');
select throws_ok(format('select public.admin_add_account(%L, %L, %L, %L)', 'courier', '12345', 'x', tests.id('zone')), 'P0001', 'invalid_account', 'a wrong number is refused');
select throws_ok(format('select public.admin_add_account(%L, %L, %L, %L)', 'courier', '+201000000031', ' ', tests.id('zone')), 'P0001', 'invalid_account', 'and an empty name');
select throws_ok(format('select public.admin_add_account(%L, %L, %L, null)', 'courier', '+201000000031', 'x'), 'P0001', 'invalid_account', 'and no zone');
select throws_ok(format('select public.admin_add_account(%L, %L, %L, %L)', 'courier', '+201000000012', 'x', tests.id('zone')), 'P0001', 'phone_in_use', 'and a number that is taken');
select is(public.admin_add_account('courier', '+201000000031', ' علي ', tests.id('zone'), 'أ ب 1', '', true), null, 'someone new waits for their first sign-in');
select throws_ok(format('select public.admin_add_account(%L, %L, %L, %L)', 'shop', '201000000031', 'x', tests.id('zone')), 'P0001', 'phone_in_use', 'and is added once');
select results_eq('select role::text, phone, name, plate_number from public.account_invites', $$ values ('courier', '201000000031', 'علي', 'أ ب 1') $$, 'the admin sees them waiting');
select tests.logout();
-- They open the wrong app first, and still become what the admin said.
insert into v values ('ali', tests.create_user('+201000000031', 'shop'));
select results_eq($$ select p.role::text, p.full_name, c.plate_number, c.status::text, c.zone_id from public.profiles p join public.couriers c using (id) where id = (select id from v where name = 'ali') $$,
  $$ values ('courier', 'علي', 'أ ب 1', 'approved', tests.id('zone')) $$, 'the first sign-in makes the approved courier');
select is_empty('select * from public.account_invites', 'and uses it up');

-- ------------------------------------------------ someone who signed in and stopped there
insert into v values ('omar', tests.create_user('+201000000032', 'shop')), ('mona', tests.create_user('+201000000033', 'courier'));
select tests.login_as(tests.id('admin'));
select is(public.admin_add_account('courier', '+201000000032', 'عمر', tests.id('zone'), '', '', false), (select id from v where name = 'omar'), 'becomes a courier at once');
select is((select status::text from public.couriers where id = (select id from v where name = 'omar')), 'pending', 'who waits when the admin did not approve');
select is(public.admin_add_account('shop', '+201000000033', 'مخبز منى', tests.id('zone'), '', 'مخبز', true), null, 'a shop waits for its owner, who stands at its place');
select is((select role::text from public.profiles where id = (select id from v where name = 'mona')), 'shop', 'their account is a shop account now');
select tests.login_as((select id from v where name = 'mona'));
select results_eq('select name, category, zone_id from public.my_account_invite()', $$ values ('مخبز منى', 'مخبز', tests.id('zone')) $$, 'the owner finds the form filled');
select is((public.register_shop('مخبز منى', 'مخبز', 31.08, 29.97, 'شارع 3', tests.id('zone'))).status::text, 'active', 'and the shop opens without waiting');
select is_empty('select * from public.my_account_invite()', 'once');

-- ------------------------------------------------ taking back
select tests.login_as(tests.id('admin'));
select lives_ok(format('select public.admin_add_account(%L, %L, %L, %L)', 'courier', '+201000000034', 'غلط', tests.id('zone')), 'an account added by mistake');
select lives_ok('select public.admin_delete_invite((select id from public.account_invites))', 'is taken back');
select throws_ok(format('select public.admin_delete_invite(%L)', gen_random_uuid()), 'P0002', 'user_not_found', 'only if it is there');
select tests.logout();
insert into v values ('late', tests.create_user('+201000000034', 'shop'));
select is_empty($$ select * from public.couriers where id = (select id from v where name = 'late') $$, 'and gives nothing after that');

-- ------------------------------------------------ editing a courier
select tests.login_as(tests.id('admin'));
select lives_ok(format('select public.admin_save_courier(%L, %L, %L, %L, %L)', tests.id('c1'), ' محمود علي ', '+201000000011', 'ن ن 9', tests.id('zone2')), 'the admin edits a courier');
select results_eq($$ select p.full_name, p.phone, c.plate_number, c.zone_id from public.profiles p join public.couriers c using (id) where id = tests.id('c1') $$,
  $$ values ('محمود علي', '+201000000011', 'ن ن 9', tests.id('zone2')) $$, 'and the same number stays as it was');
select throws_ok(format('select public.admin_save_courier(%L, %L, %L, %L, %L)', tests.id('c1'), 'x', '+201000000012', '', tests.id('zone')), 'P0001', 'phone_in_use', 'not to someone else''s number');
select throws_ok(format('select public.admin_save_courier(%L, %L, %L, %L, %L)', tests.id('c1'), '', '+201000000011', '', tests.id('zone')), 'P0001', 'invalid_account', 'not without a name');
select throws_ok(format('select public.admin_save_courier(%L, %L, %L, %L, %L)', tests.id('admin'), 'x', '+201000000041', '', tests.id('zone')), 'P0002', 'user_not_found', 'and only a courier');
select lives_ok(format('select public.admin_save_courier(%L, %L, %L, %L, %L)', tests.id('c1'), 'محمود علي', '+201000000041', 'ن ن 9', tests.id('zone')), 'a new number');
select tests.logout();
select results_eq($$ select u.phone, p.phone from auth.users u join public.profiles p using (id) where id = tests.id('c1') $$,
  $$ values ('201000000041'::text, '201000000041'::text) $$, 'moves the sign-in with it');
insert into v values ('order', tests.place_order());
select tests.login_as(tests.id('c1'));
select lives_ok($$ select public.accept_order((select id from v where name = 'order')) $$, 'the courier takes an order');
select tests.login_as(tests.id('admin'));
select throws_ok(format('select public.admin_save_courier(%L, %L, %L, %L, %L)', tests.id('c1'), 'x', '+201000000042', '', tests.id('zone')), 'P0001', 'account_has_open_orders', 'a new number would sign them out in the middle of it');
select lives_ok(format('select public.admin_save_courier(%L, %L, %L, %L, %L)', tests.id('c1'), 'محمود', '+201000000041', 'ن ن 9', tests.id('zone')), 'other details can change meanwhile');

-- ------------------------------------------------ editing a shop
select lives_ok(format('select public.admin_save_shop(%L, %L, %L, %L, %L, %L)', tests.id('shop2'), 'النور الجديد', '+201000000043', 'بقالة', 'شارع 8', tests.id('zone2')), 'the admin edits a shop');
select results_eq($$ select s.name, s.category, s.address_text, s.zone_id, p.phone from public.shops s join public.profiles p on p.id = s.owner_id where s.id = tests.id('shop2') $$,
  $$ values ('النور الجديد', 'بقالة', 'شارع 8', tests.id('zone2'), '201000000043') $$, 'with the owner''s number');
select throws_ok(format('select public.admin_save_shop(%L, %L, %L, %L, %L, %L)', tests.id('shop2'), ' ', '+201000000043', '', '', tests.id('zone')), 'P0001', 'invalid_account', 'not without a name');

-- ------------------------------------------------ zones and payments
select throws_ok(format('select public.admin_delete_zone(%L)', tests.id('zone')), 'P0001', 'zone_in_use', 'a zone with people stays');
insert into v values ('empty', public.admin_save_zone(null, 'منطقة فاضية', true, null));
select lives_ok($$ select public.admin_delete_zone((select id from v where name = 'empty')) $$, 'an empty one goes');
select throws_ok(format('select public.admin_delete_zone(%L)', gen_random_uuid()), 'P0002', 'zone_not_found', 'if it is there');
select lives_ok($$ select public.admin_delete_payment('day_pass', (select id from public.courier_day_passes where courier_id = tests.id('c2'))) $$, 'a day pass recorded by mistake goes');
select lives_ok($$ select public.admin_delete_payment('subscription', (select id from public.subscriptions where shop_id = tests.id('shop2'))) $$, 'and a subscription');
select is((select count(*)::integer from public.courier_day_passes), 3, 'one pass is gone');
select is((select count(*)::integer from public.subscriptions), 1, 'one subscription is gone');
select throws_ok(format('select public.admin_delete_payment(%L, %L)', 'subscription', gen_random_uuid()), 'P0002', 'payment_not_found', 'not one that is not there');
select throws_ok(format('select public.admin_delete_payment(%L, %L)', 'other', gen_random_uuid()), 'P0002', 'payment_not_found', 'nor of another kind');
select is((select count(*)::integer from public.admin_actions where action in ('subscriptions.delete', 'courier_day_passes.delete', 'zones.delete')), 3, 'and each is on record');

-- ------------------------------------------------ employees
select tests.login_as(tests.id('shop_owner'));
select lives_ok($$ select public.add_shop_staff('+201000000051', 'سارة') $$, 'an employee');
select tests.login_as(tests.id('c2'));
select throws_ok($$ select public.remove_shop_staff((select id from public.shop_staff limit 1)) $$, 'P0002', 'staff_not_found', 'a stranger does not remove them');
select tests.login_as(tests.id('admin'));
select lives_ok($$ select public.remove_shop_staff((select id from public.shop_staff limit 1)) $$, 'the admin does');

-- ------------------------------------------------ the shop's customers
select tests.login_as(tests.id('shop_owner'));
select lives_ok($$ select public.save_shop_customer(null, '+201234560001', ' منى ', 'شارع 1') $$, 'the shop adds a customer');
select throws_ok($$ select public.save_shop_customer(null, '+201234560001', 'x', '') $$, 'P0001', 'customer_exists', 'once');
select throws_ok($$ select public.save_shop_customer(null, '0123', 'x', '') $$, 'P0001', 'invalid_customer', 'with a real number');
select lives_ok($$ select public.update_shop_customer((select id from public.shop_customers where phone = '+201234560001'), 'منى', 'شارع 1', 29.97, 31.08) $$, 'who has a pin');
select lives_ok($$ select public.save_shop_customer((select id from public.shop_customers where phone = '+201234560001'), '+201234560002', 'منى علي', 'شارع 1') $$, 'a new name and number');
select results_eq($$ select phone, name, lat from public.shop_customers where name = 'منى علي' $$, $$ values ('+201234560002', 'منى علي', 29.97::double precision) $$, 'keep the pin');
select lives_ok($$ select public.save_shop_customer((select id from public.shop_customers where phone = '+201234560002'), '+201234560002', 'منى علي', 'شارع 2') $$, 'a new address');
select is((select lat from public.shop_customers where phone = '+201234560002'), null, 'drops it');
insert into v values ('cust', (select id from public.shop_customers where phone = '+201234560002'));
select tests.login_as(tests.id('c2'));
select throws_ok($$ select public.save_shop_customer((select id from v where name = 'cust'), '+201234560002', 'x', '') $$, '42501', 'not_a_shop_account', 'a courier edits nobody');
select tests.login_as((select id from v where name = 'mona'));
select throws_ok($$ select public.save_shop_customer((select id from v where name = 'cust'), '+201234560002', 'x', '') $$, 'P0002', 'customer_not_found', 'nor does another shop');
select tests.login_as(tests.id('admin'));

-- ------------------------------------------------ erasing leaves no old details in the log
select isnt((select count(*)::integer from public.admin_actions where details ? 'phone'), 0, 'changing a number is on record');
select lives_ok(format('select public.admin_erase_user(%L)', (select owner_id from public.shops where id = tests.id('shop2'))), 'the shop is erased');
select is((select count(*)::integer from public.admin_actions where details ?| array['phone', 'full_name', 'address_text', 'name']
            and target_id in (tests.id('shop2')::text, tests.id('shop2_owner')::text)), 0, 'and the log forgets who it was');
select tests.logout();
insert into v values ('again', tests.create_user('+201000000043', 'shop'));
select ok(true, 'and the number can start again');

select * from finish();
rollback;
