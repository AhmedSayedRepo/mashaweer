begin;
select plan(15);
select tests.seed_world();

insert into public.admin_accounts (user_id, is_super) values (tests.id('admin'), true);
insert into auth.users (email) values ('second@example.test');
insert into tests.ids select 'second', id from auth.users where email = 'second@example.test';
update public.profiles set role = 'admin' where id = tests.id('second');

select tests.login_as(tests.id('admin'));
select is((select count(*)::int from public.admin_mail_settings()), 0, 'no sender yet');
select throws_ok($$ select public.admin_save_mail_settings('مشاوير', 'send@example.test') $$, 'P0001', 'mail_password_needed', 'the first save needs the password');
select throws_ok($$ select public.admin_save_mail_settings('مشاوير', 'send@example.test', 'my normal pass') $$, 'P0001', 'invalid_app_password', 'an App Password is 16 letters');
select throws_ok($$ select public.admin_save_mail_settings('a<b>', 'send@example.test', 'abcdabcdabcdabcd') $$, 'P0001', 'invalid_mail_sender', 'no header tricks in the name');
select lives_ok($$ select public.admin_save_mail_settings('مشاوير', ' Send@Example.test ', 'abcd efgh ijkl mnop') $$, 'saves');
select results_eq($$ select sender_name, sender_email from public.admin_mail_settings() $$, $$ values ('مشاوير'::text, 'send@example.test'::text) $$, 'and shows it without the password');
select throws_ok($$ select * from public.mail_sender() $$, '42501', null, 'the password never comes back to an app');
select lives_ok($$ select public.admin_save_mail_settings('مشاوير مصر', 'send@example.test') $$, 'the name changes without the password');
select throws_ok($$ select public.admin_save_mail_settings('مشاوير', 'other@example.test') $$, 'P0001', 'mail_password_needed', 'a new address needs its own password');
select tests.logout();

select results_eq($$ select sender_name, password from public.mail_sender() $$, $$ values ('مشاوير مصر'::text, 'abcdefghijklmnop'::text) $$, 'the sending function reads it');

select tests.login_as(tests.id('second'));
select throws_ok($$ select * from public.admin_mail_settings() $$, '42501', 'super_admin_only', 'another admin does not see it');
select throws_ok($$ select public.admin_save_mail_settings('x', 'x@example.test', 'abcdabcdabcdabcd') $$, '42501', 'super_admin_only', 'or change it');
select throws_ok($$ select * from public.mail_settings $$, '42501', null, 'the table is closed');
select tests.logout();

select tests.login_as(tests.id('admin'));
select lives_ok($$ select public.admin_clear_mail_settings() $$, 'removes it');
select tests.logout();
select is((select count(*)::int from vault.secrets), 0, 'and the password with it');

select * from finish();
rollback;
