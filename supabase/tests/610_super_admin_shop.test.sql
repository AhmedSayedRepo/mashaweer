begin;
select plan(23);
select tests.seed_world();

insert into public.admin_accounts (user_id, is_super) values (tests.id('admin'), true);
insert into auth.users (email) values ('second@example.test');
insert into tests.ids select 'second', id from auth.users where email = 'second@example.test';
update public.profiles set role = 'admin' where id = tests.id('second');
-- The super admin's own number in the shop app, a second account kept apart from the admin's.
insert into tests.ids values ('mine', tests.create_user('+201000000099', 'shop'));

select tests.login_as(tests.id('second'));
select throws_ok(format('select public.super_admin_join_shop(%L, %L)', tests.id('shop'), '201000000099'),
  '42501', 'super_admin_only', 'another admin cannot join a shop');
select throws_ok($$ select * from public.super_admin_shop_row() $$, '42501', 'super_admin_only', 'nor ask where');
select tests.logout();

select tests.login_as(tests.id('shop_owner'));
select throws_ok(format('select public.super_admin_join_shop(%L, %L)', tests.id('shop2'), '201000000002'),
  '42501', 'super_admin_only', 'a shop cannot use it');
select tests.logout();

select tests.login_as(tests.id('admin'));
select throws_ok(format('select public.super_admin_join_shop(%L, %L)', tests.id('shop'), '12345'),
  'P0001', 'invalid_own_number', 'an Egyptian mobile number');
select throws_ok(format('select public.super_admin_join_shop(%L, %L)', tests.id('shop'), '201000000003'),
  'P0001', 'own_number_unusable', 'not another shop owner''s number');
select throws_ok(format('select public.super_admin_join_shop(%L, %L)', tests.id('shop'), '201000000011'),
  'P0001', 'own_number_unusable', 'not a courier''s');
select throws_ok(format('select public.super_admin_join_shop(%L, %L)', tests.id('zone'), '201000000099'),
  'P0002', 'shop_not_found', 'a real shop');
select lives_ok(format('select public.super_admin_join_shop(%L, %L)', tests.id('shop'), '+201000000099'), 'joins');
select lives_ok(format('select public.super_admin_join_shop(%L, %L)', tests.id('shop'), '201000000099'), 'twice does no harm');
select results_eq('select shop_id, joined from public.super_admin_shop_row()',
  format('values (%L::uuid, false)', tests.id('shop')), 'waiting for the sign-in');
select tests.logout();

select tests.login_as(tests.id('mine'));
select lives_ok($$ select public.accept_shop_invite((select id from public.my_shop_invites() limit 1)) $$, 'that number accepts');
select is(public.my_shop_id(), tests.id('shop'), 'and works in the shop');
select tests.logout();

select tests.login_as(tests.id('admin'));
select lives_ok(format('select public.super_admin_join_shop(%L, %L)', tests.id('shop2'), '201000000099'), 'moves to another shop');
select results_eq('select shop_id, joined from public.super_admin_shop_row()',
  format('values (%L::uuid, true)', tests.id('shop2')), 'one shop, still accepted');
select tests.logout();

select tests.login_as(tests.id('mine'));
select is(public.my_shop_id(), tests.id('shop2'), 'now in the other shop');
select tests.logout();

select tests.login_as(tests.id('admin'));
select throws_ok(format('select public.super_admin_leave_shop(%L)', tests.id('shop')),
  'P0002', 'staff_not_found', 'not in that one any more');
select lives_ok(format('select public.super_admin_leave_shop(%L)', tests.id('shop2')), 'leaves');
select is((select count(*)::int from public.super_admin_shop_row()), 0, 'nowhere now');
select ok(public.is_super_admin(), 'still the super admin');
select tests.logout();

select is((select count(*)::int from public.shops where id in (tests.id('shop'), tests.id('shop2')) and owner_id is not null), 2,
  'both shops keep their owners');

-- An employee the shop added is never taken off by leaving.
select tests.login_as(tests.id('shop_owner'));
select lives_ok($$ select public.add_shop_staff('201000000077', 'سيد') $$, 'the owner adds an employee');
select tests.logout();
select tests.login_as(tests.id('admin'));
select throws_ok(format('select public.super_admin_join_shop(%L, %L)', tests.id('shop'), '201000000077'),
  'P0001', 'staff_exists', 'their row is not taken over');
select throws_ok(format('select public.super_admin_leave_shop(%L)', tests.id('shop')),
  'P0002', 'staff_not_found', 'and not removed');
select tests.logout();

select * from finish();
rollback;
