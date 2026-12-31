begin;
select no_plan();
select tests.seed_world();

-- ------------------------------------------------ asking to join, by anyone
select tests.logout();
insert into storage.objects (bucket_id, name)
select 'courier-docs', 'signup/' || n || '1111111-1111-4111-8111-111111111111/national_id.jpg' from unnest(array[1, 2, 3]) n;
set local role anon;
select lives_ok($$ select public.request_courier_signup('  علي   حسن ', '+201000000041', 'س 1', '11111111-1111-4111-8111-111111111111', p_area => 'الهرم', p_terms_cut => 50, p_terms_min => 20) $$, 'someone with no account asks');
select throws_ok($$ select public.request_signup('admin', 'علي', '+201000000042') $$, 'P0001', 'invalid_signup', 'not to be an admin');
select throws_ok($$ select public.request_signup('shop', 'x', '+201000000042') $$, 'P0001', 'invalid_signup', 'nor without a name');
select throws_ok($$ select public.request_signup('shop', 'مخبز', '12345') $$, 'P0001', 'invalid_signup', 'nor without a real number');
select lives_ok($$ select public.request_signup('shop', 'bot', '+201000000043', '', 'http://spam') $$, 'a bot that fills the hidden field hears nothing');
select lives_ok($$ select public.request_courier_signup('تاني', '+201000000041', 'س 2', '21111111-1111-4111-8111-111111111111', p_terms_cut => 50, p_terms_min => 20) $$, 'asking twice is fine');
select lives_ok($$ select public.request_courier_signup('محمود', '+201000000011', 'س 3', '31111111-1111-4111-8111-111111111111', p_terms_cut => 50, p_terms_min => 20) $$, 'and so is a number that has an account, with the same answer');
select throws_ok('select * from public.signup_requests', '42501', null, 'nobody outside reads the requests');
select throws_ok('select * from public.signup_attempts', '42501', null, 'or who asked');
select throws_ok($$ insert into public.signup_requests (role, name, phone) values ('shop', 'xx', '201000000044') $$, '42501', null, 'or writes one directly');
reset role;

select tests.login_as(tests.id('c1'));
select is_empty('select * from public.signup_requests', 'a courier sees none');
select throws_ok('select public.admin_delete_signup(gen_random_uuid())', '42501', 'admin_only', 'and deletes none');
select tests.login_as(tests.id('admin'));
select results_eq('select role::text, name, phone, area from public.signup_requests', $$ values ('courier', 'علي حسن', '201000000041', 'الهرم') $$, 'the admin sees one request, the first');

-- ------------------------------------------------ answering
select is(public.admin_add_account('courier', '+201000000041', 'علي حسن', tests.id('zone')), null, 'accepting adds the account');
select is_empty('select * from public.signup_requests', 'and closes the request');
select tests.logout();
select public.request_signup('shop', 'مخبز', '+201000000045');
select public.request_signup('shop', 'مكتبة', '+201000000046');
select tests.create_user('+201000000045', 'shop') as owner \gset
select tests.login_as(:'owner');
select public.register_shop('مخبز', 'مخبز', 31.08, 29.97, 'شارع 3', tests.id('zone'));
select tests.login_as(tests.id('admin'));
select results_eq('select name from public.signup_requests', $$ values ('مكتبة') $$, 'someone who registers by themselves needs no answer');
select lives_ok('select public.admin_delete_signup(id) from public.signup_requests', 'refusing deletes it');
select is_empty('select * from public.signup_requests', 'and nothing of them stays');
select tests.logout();

-- ------------------------------------------------ a flood
delete from public.signup_attempts;
select set_config('request.headers', '{"cf-connecting-ip": "10.0.0.1"}', true);
select lives_ok($$ select public.request_signup('shop', 'محل', '+2010000001' || lpad(n::text, 2, '0')) from generate_series(1, 20) n $$, 'twenty from one address');
select throws_ok($$ select public.request_signup('shop', 'محل', '+201000000199') $$, 'P0001', 'too_many_signups', 'then no more that day');
select set_config('request.headers', '{"cf-connecting-ip": "10.0.0.2"}', true);
select lives_ok($$ select public.request_signup('shop', 'محل', '+201000000199') $$, 'another address still can');
insert into public.signup_attempts (ip) select 'x' || n from generate_series(1, 200) n;
select throws_ok($$ select public.request_signup('shop', 'محل', '+201000000198') $$, 'P0001', 'too_many_signups', 'until everyone together sends too many');
update public.signup_attempts set at = now() - interval '2 days';
select lives_ok($$ select public.request_signup('shop', 'محل', '+201000000198') $$, 'a day later it works again');
select is((select count(*)::int from public.signup_attempts), 1, 'and the old addresses are gone');

-- ------------------------------------------------ the newest APK
insert into public.app_releases (app, version, build, url, expires_at, created_at) values
  ('shop', '1.0.0', 1, 'https://x/1.apk', null, now() - interval '2 days'),
  ('shop', '2.0.0', 2, 'https://x/2.apk', null, now() - interval '1 day'),
  ('courier', '1.0.0', 1, 'https://x/3.apk', now() - interval '1 hour', now()),
  ('admin-mobile', '1.0.0', 1, 'https://x/4.apk', now() + interval '1 day', now());
set local role anon;
select results_eq('select app, url from public.latest_apps()', $$ values ('shop', 'https://x/2.apk') $$, 'anyone finds the newest shop app: not the admin app, nor a file that is gone');
select throws_ok('select * from public.app_releases', '42501', null, 'and only this way');
select throws_ok($$ insert into public.app_releases (app, version, build, url) values ('shop', '9', 9, 'https://evil/x.apk') $$, '42501', null, 'nobody puts another file there');
reset role;
select tests.login_as(tests.id('admin'));
select results_eq('select app from public.latest_apps()', $$ values ('admin-mobile'), ('shop') $$, 'an admin finds the admin app too');
select throws_ok('delete from public.app_releases', '42501', null, 'and only reads');

select * from finish();
rollback;
