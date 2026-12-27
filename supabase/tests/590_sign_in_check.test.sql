begin;
select plan(14);
select tests.seed_world();
select tests.login_as(tests.id('admin'));
select public.admin_add_account('courier', '+201000000081', 'سيد', tests.id('zone'), 'س 1');
select public.admin_add_account('shop', '+201000000082', 'مخبز', tests.id('zone'), '', 'مخبز');
select tests.logout();
insert into public.shop_staff (shop_id, phone, name)
select id, '201000000083', 'سارة' from public.shops where owner_id = tests.id('shop_owner');
create temp table n (name text primary key, phone text);
grant select on n to public;
insert into n
select 'owner', phone from public.profiles where id = tests.id('shop_owner')
union all select 'courier', phone from public.profiles where id = tests.id('c1');
create function tests.num(p_name text) returns text language sql stable security definer as $$ select phone from pg_temp.n where name = p_name $$;

set local role anon;
select is(public.phone_registered_for('shop', tests.num('owner')), true, 'a shop''s owner opens the shop app');
select is(public.phone_registered_for('courier', tests.num('owner')), false, 'not the courier app');
select is(public.phone_registered_for('courier', tests.num('courier')), true, 'a courier opens the courier app');
select is(public.phone_registered_for('shop', tests.num('courier')), false, 'not the shop app');
select is(public.phone_registered_for('courier', '+201000000081'), true, 'a courier the admin added, before the first code');
select is(public.phone_registered_for('shop', '+201000000081'), false, 'and not the shop app');
select is(public.phone_registered_for('shop', '201000000082'), true, 'a shop the admin added');
select is(public.phone_registered_for('shop', '201000000083'), true, 'an employee a shop added');
select is(public.phone_registered_for('courier', '201000000083'), false, 'who is no courier');
select is(public.phone_registered_for('shop', '201099999999'), false, 'nobody knows this number');
select is(public.phone_registered_for('admin', '201000000082'), null::boolean, 'only the two apps');
select is(public.phone_registered_for('shop', '12345'), null::boolean, 'only Egyptian mobiles');
reset role;
insert into public.phone_checks (ip) select '' from generate_series(1, 600);
set local role anon;
select is(public.phone_registered_for('shop', '201000000082'), null::boolean, 'asked too often: no answer');
reset role;
select ok(not has_table_privilege('anon', 'public.phone_checks', 'select'), 'nobody reads who asked');
select * from finish();
rollback;
