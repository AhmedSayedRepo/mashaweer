begin;
select plan(24);
select tests.seed_world();

-- shop_owner is +201000000002, c1 is +201000000011, the admin +201000000001.
select tests.login_as(tests.id('admin'));
select lives_ok($$ select public.admin_set_login_email('201000000002', ' Shop@Example.test ') $$, 'an email for a shop');
select is(public.admin_login_email('201000000002'), 'shop@example.test', 'kept in lower case');
select throws_ok($$ select public.admin_set_login_email('201000000002', 'not an email') $$, 'P0001', 'invalid_email', 'checked');
select throws_ok($$ select public.admin_set_login_email('201000000001', 'a@example.test') $$, 'P0001', 'cannot_change_admin', 'never for an admin');
select throws_ok($$ select public.admin_set_login_email('201000000099', 'a@example.test') $$, 'P0002', 'user_not_found', 'only for a shop or a courier');
select public.admin_add_account('courier', '201000000070', 'سيد', tests.id('zone'));
select lives_ok($$ select public.admin_set_login_email('201000000070', 'new@example.test', true) $$, 'and before the first sign-in');
select throws_ok('select * from public.login_emails', '42501', null, 'the table is closed');
select throws_ok('select * from public.account_mails', '42501', null, 'and the queue');
select throws_ok($$ select public.queue_account_mail('code', '201000000002') $$, '42501', null, 'nobody queues from outside');
select throws_ok($$ select * from public.claim_account_mail(gen_random_uuid()) $$, '42501', null, 'or reads what is queued');
select tests.login_as(tests.id('c1'));
select throws_ok($$ select public.admin_set_login_email('201000000011', 'me@example.test') $$, '42501', 'admin_only', 'a courier does not set one');
select throws_ok($$ select public.admin_login_email('201000000002') $$, '42501', 'admin_only', 'or read one');
select tests.logout();

select is((select count(*)::int from public.account_mails where kind = 'welcome' and phone = '201000000070'), 1, 'the welcome is queued');
select results_eq($$ select kind, email, name, role::text from public.claim_account_mail((select id from public.account_mails where phone = '201000000070')) $$,
  $$ values ('welcome', 'new@example.test', 'سيد', 'courier') $$, 'and read once');
select is_empty($$ select * from public.claim_account_mail((select id from public.account_mails where phone = '201000000070')) $$, 'not twice');

select public.send_login_code('{"user": {"phone": "201000000002"}, "sms": {"otp": "135790"}}');
select results_eq($$ select kind, email, code from public.claim_account_mail((select id from public.account_mails where phone = '201000000002')) $$,
  $$ values ('code', 'shop@example.test', '135790') $$, 'a sign-in code goes to the email too');
select public.send_login_code('{"user": {"phone": "201000000011"}, "sms": {"otp": "246800"}}');
select is((select count(*)::int from public.account_mails where phone = '201000000011'), 0, 'nothing for a number without one');
select public.send_login_code(jsonb_build_object('user', jsonb_build_object('phone', '201000000002'), 'sms', jsonb_build_object('otp', n::text))) from generate_series(100001, 100010) n;
select is((select count(*)::int from public.account_mails where kind = 'code' and phone = '201000000002'), 5, 'at most five codes an hour');
select public.send_login_code('{"user": {"phone": "201000000070", "new_phone": "201000000071"}, "sms": {"otp": "111222", "phone": "201000000070"}}');
select is((select count(*)::int from public.account_mails where kind = 'code' and phone = '201000000070'), 0, 'a change of number is not mailed');

-- a number that changes hands loses its email
select tests.login_as(tests.id('admin'));
select public.admin_save_shop((select id from public.shops where owner_id = tests.id('shop_owner')), 'صيدلية الهرم', '201000000072', 'pharmacy', '', tests.id('zone'));
select is(public.admin_login_email('201000000002'), null, 'the old number forgets it');
select is(public.admin_login_email('201000000072'), null, 'and the new one waits for the admin');
select public.admin_delete_invite((select id from public.account_invites where phone = '201000000070'));
select is(public.admin_login_email('201000000070'), null, 'so does an invite taken back');
select lives_ok($$ select public.admin_set_login_email('201000000072', 'owner@example.test') $$, 'set again');
select public.admin_erase_user(tests.id('shop_owner'));
select is(public.admin_login_email('201000000072'), null, 'and an erased account');
select tests.logout();

select * from finish();
rollback;
