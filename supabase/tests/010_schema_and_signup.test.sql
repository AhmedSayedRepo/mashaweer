begin;
select plan(9);

-- Every public table has RLS.
select is(
  (select count(*)::int from pg_tables where schemaname = 'public' and not rowsecurity),
  0, 'every table in public has row level security enabled');

-- anon can read nothing.
select is(
  (select count(*)::int from information_schema.role_table_grants
    where table_schema = 'public' and grantee = 'anon'),
  0, 'anon has no table privileges in public');

-- authenticated has no direct INSERT/UPDATE/DELETE except profiles.full_name.
select is(
  (select count(*)::int from information_schema.role_table_grants
    where table_schema = 'public' and grantee = 'authenticated'
      and privilege_type in ('INSERT', 'DELETE', 'TRUNCATE')),
  0, 'authenticated cannot insert/delete rows directly');

select tests.seed_world();

-- Sign-up role handling
insert into tests.ids values ('new_courier', tests.create_user('+201555000001', 'courier')),
                             ('wannabe_admin', tests.create_user('+201555000002', 'admin'));
select is((select role::text from public.profiles where id = tests.id('new_courier')),
  'courier', 'sign-up as courier gives courier role');
select is((select role::text from public.profiles where id = tests.id('wannabe_admin')),
  'shop', 'sign-up claiming admin gets shop role, not admin');

-- Profiles are private
select tests.login_as(tests.id('shop_owner'));
select is((select count(*)::int from public.profiles), 1, 'a shop sees only its own profile');
select is((select count(*)::int from public.shops), 1, 'a shop sees only its own shop');
select throws_ok($$ update public.profiles set role = 'admin' where id = auth.uid() $$,
  '42501', null, 'a user cannot promote themself to admin');
select tests.logout();

select tests.login_as(tests.id('admin'));
select is((select count(*)::int from public.shops), 2, 'admin sees all shops');
select tests.logout();

select * from finish();
rollback;
