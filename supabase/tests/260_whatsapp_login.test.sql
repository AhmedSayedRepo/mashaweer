begin;
select plan(19);
select tests.seed_world();
create temp table t (name text primary key, ticket uuid, word text);
grant all on t to public;
-- What the app writes (whatsAppLoginMessageAr).
create function tests.message(p_word text) returns text language sql immutable as $$
  select 'أنا بدخل على تطبيق مشاوير دلوقتي.' || E'\n' || p_word || E'\n' || 'لو حد تاني طلب منك تبعت الرسالة دي، ماتبعتهاش.' $$;
create function tests.ask(p_phone text) returns void language sql security definer as $$
  select public.send_login_code(jsonb_build_object('user', jsonb_build_object('phone', p_phone), 'sms', jsonb_build_object('otp', '123456')))
$$;

select tests.ask('201234567890');
set local role anon;
select is_empty($$ select * from public.start_whatsapp_login('+201234567890') $$, 'off until there is a number');
reset role;
update public.app_settings set value = '"201000000099"' where key = 'whatsapp_login_number';

set local role anon;
select is_empty($$ select * from public.start_whatsapp_login('+201111111111') $$, 'a number that asked for no code gets nothing');
insert into t select 'mine', ticket, word from public.start_whatsapp_login('+201234567890');
insert into t select 'other', ticket, word from public.start_whatsapp_login('+201234567890');
select matches((select word from t where name = 'mine'), '^[0-9A-F]{10}$', 'the app gets a word to send');
select is(public.whatsapp_login_code((select ticket from t where name = 'mine')), null, 'no code before the message');
select throws_ok($$ select public.confirm_whatsapp_login('201234567890', 'x') $$, '42501', null, 'an app cannot say that a message came');
select throws_ok('select * from public.whatsapp_logins', '42501', null, 'nor read the list');
reset role;

select is(public.confirm_whatsapp_login('201222222222', tests.message((select word from t where name = 'mine'))), false, 'the word from another number does nothing');
select is(public.confirm_whatsapp_login('201234567890', tests.message('ABCDEF0123')), false, 'nor does a wrong word');
select is(public.confirm_whatsapp_login('201234567890', (select word from t where name = 'mine')), false, 'nor the word alone');
select is(public.confirm_whatsapp_login('201234567890', 'رقم الأوردر ' || (select word from t where name = 'mine')), false, 'nor inside other words');
select is(public.confirm_whatsapp_login('201234567890', split_part(tests.message((select word from t where name = 'mine')), 'لو حد', 1)), false, 'nor the message without its last line');
select is(public.confirm_whatsapp_login('201234567890', null), false, 'nor a message without text');
select is(public.confirm_whatsapp_login('201234567890', tests.message((select word from t where name = 'mine')) || E'\n'), true, 'the app''s message from the right number');
select is(public.whatsapp_login_code((select ticket from t where name = 'mine')), '123456', 'opens the code for the app that asked');
select is(public.whatsapp_login_code((select ticket from t where name = 'other')), null, 'and for no other');

select tests.login_as(tests.id('admin'));
select isnt_empty($$ select 1 from public.admin_login_codes() where phone = '201234567890' $$, 'the admin still sees the code to send by hand');
select tests.logout();

update public.whatsapp_logins set created_at = now() - interval '11 minutes';
select is(public.whatsapp_login_code((select ticket from t where name = 'mine')), null, 'over after ten minutes');

-- An admin's account is never opened this way.
insert into public.login_codes (phone, code) values ('201000000001', '654321');
insert into t select 'admin', ticket, word from public.start_whatsapp_login('201000000001');
select public.confirm_whatsapp_login('201000000001', tests.message((select word from t where name = 'admin')));
select is(public.whatsapp_login_code((select ticket from t where name = 'admin')), null, 'not for an admin account');
select tests.ask('201234567890');
select public.start_whatsapp_login('201234567890') from generate_series(1, 9);
select is((select count(*)::integer from public.whatsapp_logins where phone = '201234567890'), 5, 'five tries at a time');
select * from finish();
rollback;
