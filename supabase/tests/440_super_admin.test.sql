begin;
select plan(27);
select tests.seed_world();

-- The project's first admin is the super admin (the migration does this); a second admin is not.
insert into public.admin_accounts (user_id, is_super) values (tests.id('admin'), true);
insert into auth.users (email) values ('second@example.test'), ('new@example.test'), ('stranger@example.test');
insert into tests.ids select split_part(email, '@', 1), id from auth.users where email like '%@example.test';
update public.profiles set role = 'admin' where id = tests.id('second');

select tests.login_as(tests.id('admin'));
select ok(public.is_super_admin(), 'the super admin');
select is((select count(*)::int from public.admin_list()), 2, 'sees every admin');
select is((select user_id from public.admin_list() limit 1), tests.id('admin'), 'themself first');
select is(public.admin_check_email('free@example.test'), null, 'a free email');
select throws_ok($$ select public.admin_check_email('Second@example.test ') $$, 'P0001', 'admin_exists', 'already an admin');
select throws_ok($$ select public.admin_check_email('stranger@example.test') $$, 'P0001', 'email_in_use', 'someone else''s account is not taken over');
select throws_ok(format('select public.admin_grant(%L, %L)', tests.id('shop_owner'), 'x'), 'P0001', 'email_in_use', 'a shop owner cannot become an admin');
select throws_ok(format('select public.admin_grant(%L, %L)', tests.id('new'), ' '), 'P0001', 'invalid_admin', 'a name is needed');
select lives_ok(format('select public.admin_grant(%L, %L)', tests.id('new'), 'سارة'), 'adds an admin');
select is((select count(*)::int from public.admin_list()), 3, 'who is listed');
select throws_ok(format('select public.admin_remove(%L)', tests.id('admin')), 'P0001', 'cannot_remove_super_admin', 'the super admin cannot be removed');
select tests.logout();

select tests.login_as(tests.id('new'));
select ok(public.is_admin(), 'the new admin is an admin');
select ok(not public.is_super_admin(), 'and not the super admin');
select throws_ok($$ select * from public.admin_list() $$, '42501', 'super_admin_only', 'an admin does not manage admins');
select throws_ok(format('select public.admin_grant(%L, %L)', tests.id('stranger'), 'x'), '42501', 'super_admin_only', 'cannot add');
select throws_ok(format('select public.admin_remove(%L)', tests.id('second')), '42501', 'super_admin_only', 'cannot remove');
select throws_ok($$ select * from public.admin_accounts $$, '42501', null, 'the table is closed');
select throws_ok(format('select public.end_admin_sessions(%L)', tests.id('admin')), '42501', null, 'so is signing others out');
select tests.logout();

select tests.login_as(tests.id('admin'));
select lives_ok(format('select public.admin_remove(%L)', tests.id('new')), 'removes an admin');
select is(public.admin_check_email('new@example.test'), tests.id('new'), 'who can be added again');
select throws_ok(format('select public.admin_remove(%L)', tests.id('new')), 'P0002', 'user_not_found', 'only once');
select tests.logout();

select tests.login_as(tests.id('new'));
select ok(not public.is_admin(), 'a removed admin is not an admin');
select throws_ok($$ select * from public.admin_map_orders() $$, '42501', 'admin_only', 'and sees nothing of the dashboard');
select tests.logout();

select tests.login_as(tests.id('admin'));
select lives_ok(format('select public.admin_grant(%L, %L)', tests.id('new'), 'سارة'), 'adds them again');
select is((select count(*)::int from public.admin_list()), 3, 'and they are back');
select tests.logout();

select tests.login_as(tests.id('shop_owner'));
select ok(not public.is_super_admin(), 'a shop is not the super admin');
select throws_ok($$ select public.admin_check_email('new@example.test') $$, '42501', 'super_admin_only', 'and learns nothing about emails');
select tests.logout();

select * from finish();
rollback;
