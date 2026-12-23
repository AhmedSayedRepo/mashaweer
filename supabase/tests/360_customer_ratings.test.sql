begin;
select plan(24);
select tests.seed_world();
create temp table o (name text primary key, id uuid, token text);
grant all on o to public;
create function tests.token(p_name text) returns text language sql stable security definer as $$ select token from o where name = p_name $$;
create function tests.carry(p_name text) returns void language plpgsql as $$
begin
  insert into o (name, id) select p_name, tests.place_order();
  update o set token = (select track_token from public.orders where id = o.id) where name = p_name;
  perform tests.login_as(tests.id('c1'));
  perform public.accept_order((select id from o where name = p_name));
  perform public.advance_order((select id from o where name = p_name), 'picked_up');
  perform tests.logout();
end $$;

insert into o (name, id) select 'waiting', tests.place_order();
update o set token = (select track_token from public.orders where id = o.id);
set local role anon;
select is_empty($$ select * from public.public_order_rating(tests.token('waiting')) $$, 'no courier yet, no rating');
select throws_ok($$ select public.public_rate_courier(tests.token('waiting'), 5) $$, 'P0001', 'order_not_delivered', 'nor anyone to rate');
reset role;

select tests.carry('a');
set local role anon;
select results_eq($$ select average, ratings, my_stars::int from public.public_order_rating(tests.token('a')) $$,
  $$ values (null::numeric, 0, null::int) $$, 'a courier nobody rated');
select throws_ok($$ select public.public_rate_courier(tests.token('a'), 5) $$, 'P0001', 'order_not_delivered', 'not while on the way');
reset role;
update public.orders set status = 'delivered', delivered_at = now() where id = (select id from o where name = 'a');

set local role anon;
select throws_ok($$ select public.public_rate_courier(tests.token('a'), 0) $$, 'P0001', 'invalid_rating', 'one star at least');
select throws_ok($$ select public.public_rate_courier(tests.token('a'), 6) $$, 'P0001', 'invalid_rating', 'five at most');
select throws_ok($$ select public.public_rate_courier(tests.token('a'), null) $$, 'P0001', 'invalid_rating', 'and never nothing');
select throws_ok($$ select public.public_rate_courier(repeat('0', 32), 5) $$, 'P0002', 'order_not_found', 'only with a real link');
select throws_ok($$ select public.public_rate_courier(null, 5) $$, 'P0002', 'order_not_found', 'or any link at all');
select lives_ok($$ select public.public_rate_courier(tests.token('a'), 2) $$, 'the customer rates a delivered order');
select lives_ok($$ select public.public_rate_courier(tests.token('a'), 4) $$, 'and may change it');
select results_eq($$ select average, ratings, my_stars::int from public.public_order_rating(tests.token('a')) $$,
  $$ values (4.0, 1, 4) $$, 'one rating, as last given');
select throws_ok('select * from public.customer_ratings', '42501', null, 'the table is not public');
select throws_ok('select * from public.shop_courier_ratings()', '42501', null, 'nor the shops'' function');
reset role;

select tests.carry('b');
update public.orders set status = 'delivered', delivered_at = now() where id = (select id from o where name = 'b');
set local role anon;
select public.public_rate_courier(tests.token('b'), 5);
reset role;

select tests.login_as(tests.id('shop_owner'));
select results_eq($$ select average, ratings from public.shop_courier_ratings() where order_id = (select id from o where name = 'a') $$,
  $$ values (4.5, 2) $$, 'the shop sees the average of its order''s courier');
select is((select count(*)::int from public.shop_courier_ratings()), 2, 'for the orders that have a courier');
select is_empty('select * from public.customer_ratings', 'but not who gave what');
select throws_ok('select * from public.admin_customer_ratings()', '42501', 'admin_only', 'nor every courier');
select tests.login_as(tests.id('shop2_owner'));
select is_empty('select * from public.shop_courier_ratings()', 'another shop gets nothing for these orders');
select tests.login_as(tests.id('c1'));
select is_empty('select * from public.customer_ratings', 'a courier cannot see who rated them');
select throws_ok(format('select * from public.courier_customer_rating(%L)', tests.id('c1')), '42501', null, 'the helper is internal');
select tests.login_as(tests.id('admin'));
select results_eq('select courier_id, average, ratings from public.admin_customer_ratings()',
  $$ values (tests.id('c1'), 4.5, 2) $$, 'the admin sees the average');
select is((select count(*)::int from public.customer_ratings), 2, 'and each rating');
select tests.logout();

update public.orders set delivered_at = now() - interval '25 hours' where id = (select id from o where name = 'a');
set local role anon;
select throws_ok($$ select public.public_rate_courier(tests.token('a'), 1) $$, 'P0002', 'order_not_found', 'a day later the link stops');
reset role;

select * from finish();
rollback;
