begin;
select no_plan();
select tests.seed_world();

-- ------------------------------------------------ Auth hands over a code
select is(public.send_login_code('{"user": {"phone": "201000000061"}, "sms": {"otp": "111111"}}'), '{}'::jsonb, 'a code for a new number is kept');
select is(public.send_login_code('{"user": {"phone": "201000000061"}, "sms": {"otp": "222222"}}'), '{}'::jsonb, 'and the next one replaces it');
select is(public.send_login_code('{"user": {"phone": "201000000011"}, "sms": {"otp": "333333"}}'), '{}'::jsonb, 'also for someone with an account');
select ok(public.send_login_code('{"user": {"phone": "15551234567"}, "sms": {"otp": "444444"}}') ? 'error', 'a number abroad is refused');
select ok(public.send_login_code('{"user": {"phone": "201000000012", "new_phone": "201000000013"}, "sms": {"otp": "777777"}}') ? 'error', 'a change of number is not mixed up with the old number');
select ok(public.send_login_code('{}') ? 'error', 'and so is nothing at all');

-- ------------------------------------------------ who sees it
select tests.logout();
set local role anon;
select throws_ok('select * from public.login_codes', '42501', null, 'nobody outside reads the codes');
select throws_ok('select * from public.admin_login_codes()', '42501', null, 'or asks for them');
select throws_ok($$ select public.send_login_code('{}') $$, '42501', null, 'or writes one');
reset role;
select tests.login_as(tests.id('c1'));
select throws_ok('select * from public.login_codes', '42501', null, 'a courier does not read them');
select throws_ok('select * from public.admin_login_codes()', '42501', 'admin_only', 'in any way');
select throws_ok($$ select public.send_login_code('{}') $$, '42501', null, 'or write one');
select tests.login_as(tests.id('admin'));
select throws_ok('select * from public.login_codes', '42501', null, 'the admin reads them only through the list');
select results_eq('select phone, code from public.admin_login_codes() order by phone', $$ values ('201000000011', '333333'), ('201000000061', '222222') $$, 'which has the newest code of each number');
select is((select role::text from public.admin_login_codes() where phone = '201000000011'), 'courier', 'and says who has an account');

-- ------------------------------------------------ until it is used or old
select tests.logout();
update auth.users set last_sign_in_at = now() + interval '1 second' where phone like '%201000000011';
select tests.login_as(tests.id('admin'));
select results_eq('select phone from public.admin_login_codes()', $$ values ('201000000061') $$, 'a used code leaves the list');
select tests.logout();
update public.login_codes set created_at = now() - interval '11 minutes';
select tests.login_as(tests.id('admin'));
select is_empty('select * from public.admin_login_codes()', 'and so does an old one');
select tests.logout();
select public.send_login_code('{"user": {"phone": "201000000062"}, "sms": {"otp": "555555"}}');
select is((select count(*)::int from public.login_codes), 1, 'old codes are deleted when the next one comes');

-- ------------------------------------------------ never an admin's
select tests.create_user('+201000000063', 'shop') as boss \gset
update public.profiles set role = 'admin' where id = :'boss';
select public.send_login_code('{"user": {"phone": "201000000063"}, "sms": {"otp": "666666"}}');
select tests.login_as(tests.id('admin'));
select is_empty($$ select * from public.admin_login_codes() where phone = '201000000063' $$, 'the code of an admin account is not shown');

select * from finish();
rollback;
