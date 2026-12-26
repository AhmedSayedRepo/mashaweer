begin;
select plan(46);
select tests.seed_world();
create temp table v (name text primary key, id uuid);
grant all on v to public;
-- The two moments of a first sign-in, apart: asking for a code, and typing it.
create function tests.ask(p_phone text, p_data jsonb default '{}', p_password text default 'made up by Auth') returns uuid
language sql security definer as $$
  insert into auth.users (phone, raw_user_meta_data, encrypted_password) values (p_phone, p_data, p_password) returning id $$;
create function tests.confirm(p_name text) returns void language sql security definer as $$
  update auth.users set phone_confirmed_at = now() where id = (select id from pg_temp.v where name = p_name) $$;
create function tests.vid(p_name text) returns uuid language sql stable security definer as $$ select id from pg_temp.v where name = p_name $$;

-- ------------------------------------------------ what the admin added waits for the code
select tests.login_as(tests.id('admin'));
select public.admin_add_account('courier', '+201000000081', 'سيد', tests.id('zone'), 'س 1');
select public.admin_add_account('shop', '+201000000082', 'مخبز', tests.id('zone'), '', 'مخبز');
select tests.logout();
insert into v values ('courier', tests.ask('201000000081', '{"role": "shop", "full_name": "حد تاني"}')), ('baker', tests.ask('201000000082', '{"role": "courier", "full_name": "حد تاني"}'));
select results_eq($$ select role::text, full_name from public.profiles where id = tests.vid('courier') $$, $$ values ('courier', '') $$, 'asked for a code: the role the admin chose, and no name');
select is_empty($$ select 1 from public.couriers where id = tests.vid('courier') $$, 'but no courier yet');
select is((select count(*)::int from public.account_invites), 2, 'and what the admin added still waits');
select tests.login_as(tests.vid('baker'));
select is_empty('select * from public.my_account_invite()', 'a number that is not proven finds no invitation');
select throws_ok(format('select public.register_shop(%L, %L, 31.08, 29.97, %L, %L)', 'مخبز', 'مخبز', 'شارع', tests.id('zone')), 'P0001', 'phone_not_confirmed', 'and registers nothing');
select tests.logout();
select tests.confirm('courier');
select results_eq($$ select p.full_name, c.plate_number, c.status::text from public.couriers c join public.profiles p using (id) where id = tests.vid('courier') $$,
  $$ values ('سيد', 'س 1', 'approved') $$, 'the code makes the courier the admin added');
select is_empty($$ select 1 from public.account_invites where role = 'courier' $$, 'once');
select tests.confirm('baker');
select tests.login_as(tests.vid('baker'));
select results_eq('select name from public.my_account_invite()', $$ values ('مخبز') $$, 'and the shop''s owner finds the form filled');
select is((public.register_shop('مخبز', 'مخبز', 31.08, 29.97, 'شارع 3', tests.id('zone'))).status::text, 'active', 'and registers it');
select tests.logout();

-- ------------------------------------------------ codes only
select is((select encrypted_password from auth.users where id = tests.vid('courier')), '', 'the first code clears what the account was made with');
insert into v values ('plain', tests.ask('201000000083'));
select is((select encrypted_password from auth.users where id = tests.vid('plain')), 'made up by Auth', 'not before it');
insert into auth.users (email, encrypted_password) values ('boss@example.test', 'their password');
update auth.users set email_confirmed_at = now(), phone_confirmed_at = now() where email = 'boss@example.test';
select is((select encrypted_password from auth.users where email = 'boss@example.test'), 'their password', 'an account with an email keeps its password');
insert into auth.users (email, raw_user_meta_data) values ('new@example.test', '{"full_name": "سارة"}');
select is((select full_name from public.profiles p join auth.users u using (id) where u.email = 'new@example.test'), 'سارة', 'and its name');

-- As Supabase Auth itself.
set local session authorization supabase_auth_admin;
select lives_ok(format('update auth.users set encrypted_password = %L, last_sign_in_at = now() where id = %L', 'mine', tests.id('c1')), 'signing in goes on as always');
select throws_ok(format('update auth.users set phone_change = %L where id = %L', '201000000099', tests.id('c1')), '42501', 'sign_in_is_the_admins', 'a courier does not move to another number by themselves');
select throws_ok(format('update auth.users set phone = %L where id = %L', '201000000099', tests.id('shop_owner')), '42501', 'sign_in_is_the_admins', 'nor a shop');
select throws_ok(format('update auth.users set email_change = %L where id = %L', 'a@example.test', tests.id('c1')), '42501', 'sign_in_is_the_admins', 'or add an email');
select throws_ok(format('update auth.users set email = %L where id = %L', 'a@example.test', tests.id('c1')), '42501', 'sign_in_is_the_admins', 'in any way');
select lives_ok($$ update auth.users set encrypted_password = 'new', email_change = 'b@example.test' where email = 'boss@example.test' $$, 'an admin''s account changes its own');
reset session authorization;
select is((select encrypted_password from auth.users where id = tests.id('c1')), '', 'and a password set on a number is not kept');
select is((select encrypted_password from auth.users where email = 'boss@example.test'), 'new', 'an admin''s is');

-- ------------------------------------------------ an employee
insert into v values ('emp', tests.ask('201000000084', '{"role": "shop"}'));
select tests.login_as(tests.id('shop_owner'));
select public.add_shop_staff('+201000000084', 'هدى');
select tests.login_as(tests.vid('emp'));
select is_empty('select * from public.my_shop_invites()', 'no invitation before the code');
select tests.logout();
insert into v select 'invite', id from public.shop_staff where phone = '201000000084';
select tests.login_as(tests.vid('emp'));
select throws_ok(format('select public.accept_shop_invite(%L)', tests.vid('invite')), 'P0002', 'invite_not_found', 'nor by its id');
select tests.logout();
select tests.confirm('emp');
select tests.login_as(tests.vid('emp'));
select lives_ok('select public.accept_shop_invite((select id from public.my_shop_invites()))', 'after it they join');
select tests.logout();

-- ------------------------------------------------ which kind of account
insert into v values ('mixed', tests.ask('201000000085', '{"role": "shop"}'));
select tests.login_as(tests.vid('mixed'));
select throws_ok($$ select public.choose_account_type('courier') $$, 'P0001', 'phone_not_confirmed', 'not before the code');
select tests.logout();
select tests.confirm('mixed');
select tests.login_as(tests.vid('mixed'));
select is(public.choose_account_type('courier')::text, 'courier', 'whoever has the number says what they are');
select throws_ok($$ select public.choose_account_type('admin') $$, 'P0001', 'invalid_account', 'not an admin');
select throws_ok($$ select public.register_courier('م 1', gen_random_uuid()) $$, '23503', null, 'they register as that');
select tests.login_as(tests.id('c1'));
select throws_ok($$ select public.choose_account_type('shop') $$, 'P0001', 'account_has_records', 'not once something is registered');
select tests.logout();
insert into v select 'mailonly', id from auth.users where email = 'new@example.test';
select tests.login_as(tests.vid('mailonly'));
select throws_ok(format('select public.register_shop(%L, %L, 31.08, 29.97, %L, %L)', 'محل', 'x', 'x', tests.id('zone')), 'P0001', 'phone_not_confirmed', 'an account without a number is no shop');
select throws_ok($$ select public.choose_account_type('courier') $$, 'P0001', 'phone_not_confirmed', 'nor a courier');
select tests.logout();

-- ------------------------------------------------ added while the code is on its way
insert into v values ('soon', tests.ask('201000000086', '{"role": "shop"}'));
select tests.login_as(tests.id('admin'));
select is(public.admin_add_account('courier', '+201000000086', 'نادر', tests.id('zone')), null, 'they wait like someone who was never seen');
select tests.logout();
select tests.confirm('soon');
select results_eq($$ select status::text from public.couriers where id = tests.vid('soon') $$, $$ values ('approved') $$, 'until the code');

-- ------------------------------------------------ a new number closes the old ways in
insert into auth.sessions (user_id) values (tests.id('c2'));
insert into auth.identities (user_id, provider, identity_data) values (tests.id('c2'), 'phone', '{"phone": "201000000012"}'), (tests.id('c2'), 'email', '{}');
insert into auth.one_time_tokens (user_id) values (tests.id('c2'));
insert into auth.mfa_factors (user_id, status) values (tests.id('c2'), 'verified');
insert into public.push_tokens (token, user_id) values ('ExponentPushToken[old]', tests.id('c2'));
update auth.users set email = 'old@example.test', phone_change = '201000000098', phone_change_token = 'x', confirmation_token = 'x', recovery_token = 'x', encrypted_password = 'x' where id = tests.id('c2');
select tests.login_as(tests.id('admin'));
select lives_ok(format('select public.admin_save_courier(%L, %L, %L, %L, %L)', tests.id('c2'), 'كريم', '+201000000087', 'ل 1', tests.id('zone')), 'the admin moves the number');
select tests.logout();
select results_eq(format($$ select phone, email, phone_change, phone_change_token, confirmation_token, recovery_token, encrypted_password from auth.users where id = %L $$, tests.id('c2')),
  $$ values ('201000000087'::text, null::text, ''::text, ''::text, ''::text, ''::text, ''::text) $$, 'nothing of the old sign-in is left');
select is((select count(*)::int from auth.sessions where user_id = tests.id('c2')) + (select count(*)::int from auth.one_time_tokens where user_id = tests.id('c2'))
  + (select count(*)::int from auth.mfa_factors where user_id = tests.id('c2')) + (select count(*)::int from public.push_tokens where user_id = tests.id('c2')), 0, 'no session, code, second step or phone');
select results_eq(format('select provider, identity_data ->> %L from auth.identities where user_id = %L', 'phone', tests.id('c2')), $$ values ('phone', '201000000087') $$, 'and only the number to sign in with');

-- The number that Auth has is another one: saving the right one puts it back.
update auth.users set phone = '201000000097' where id = tests.id('c2');
select tests.login_as(tests.id('admin'));
select public.admin_save_courier(tests.id('c2'), 'كريم', '+201000000087', 'ل 1', tests.id('zone'));
select tests.logout();
select is((select phone from auth.users where id = tests.id('c2')), '201000000087', 'an account whose two numbers differ is put right');

-- ------------------------------------------------ erasing
insert into auth.sessions (user_id) values (tests.id('c2'));
insert into auth.mfa_factors (user_id, status) values (tests.id('c2'), 'unverified');
update auth.users set encrypted_password = 'x', email_change = 'x@example.test' where id = tests.id('c2');
select tests.login_as(tests.id('admin'));
select lives_ok(format('select public.admin_erase_user(%L)', tests.id('c2')), 'an account is erased');
select tests.logout();
select results_eq(format('select phone, encrypted_password, email_change from auth.users where id = %L', tests.id('c2')), $$ values (null::text, ''::text, ''::text) $$, 'and nothing signs in to it');
select is((select count(*)::int from auth.sessions where user_id = tests.id('c2')) + (select count(*)::int from auth.mfa_factors where user_id = tests.id('c2')), 0, 'from anywhere');

-- ------------------------------------------------ real places, and who may call
select tests.login_as(tests.id('admin'));
select public.admin_add_account('shop', '+201000000088', 'مكتبة', tests.id('zone'));
select tests.logout();
insert into v values ('nowhere', tests.create_user('+201000000088', 'shop'));
select tests.login_as(tests.vid('nowhere'));
select throws_ok(format('select public.register_shop(%L, %L, %L, 29.97, %L, %L)', 'مكتبة', 'x', 'NaN', 'x', tests.id('zone')), 'P0001', 'invalid_location', 'a shop is at a real point');
select isnt_empty('select 1 from public.my_account_invite()', 'and the invitation still waits');
select is((public.register_shop(repeat('م', 200), 'x', 31.08, 29.97, repeat('ش', 900), tests.id('zone'))).name, repeat('م', 80), 'its texts are as long as the admin''s forms allow');
select tests.logout();
select ok(not has_function_privilege('authenticated', 'public.close_sign_in(uuid)', 'execute')
  and not has_function_privilege('authenticated', 'public.claim_account_invite(uuid, text)', 'execute')
  and not has_function_privilege('authenticated', 'public.my_proven_phone()', 'execute')
  and not has_function_privilege('anon', 'public.choose_account_type(text)', 'execute'), 'each function is open to its own caller only');
select ok(has_function_privilege('authenticated', 'public.choose_account_type(text)', 'execute'), 'an app may ask for the right kind of account');

select * from finish();
rollback;
