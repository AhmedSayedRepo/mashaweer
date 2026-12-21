begin;
select plan(17);
select tests.seed_world();

select tests.login_as(tests.id('shop_owner'));
select lives_ok($$ select public.request_courier('شارع 9', '+201234567890', 30, 0, 'منى', '', 29.98, 31.09) $$, 'first order');
select is((select name || '|' || address || '|' || orders_count from public.shop_customers), 'منى|شارع 9|1',
  'customer saved from the order');
select is((select lat || ',' || lng from public.shop_customers), '29.98,31.09', 'pin saved');
select lives_ok($$ select public.request_courier('شارع 9 الدور 3', '+201234567890', 30) $$, 'second order, no name, no pin');
select is((select name || '|' || address || '|' || orders_count from public.shop_customers), 'منى|شارع 9 الدور 3|2',
  'name kept, address refreshed, count up');
select is((select lat || ',' || lng from public.shop_customers), '29.98,31.09', 'pin kept when none given');

select is(public.import_shop_customers('[{"phone":"+201111111111","name":"علي","address":"شارع 5"},
  {"phone":"0111","name":"bad"},{"phone":"+201234567890","name":"","address":""}]'::jsonb), 2, 'import saves valid rows');
select is((select count(*)::int from public.shop_customers), 2, 'import merges by phone');
select is((select name from public.shop_customers where phone = '+201234567890'), 'منى', 'empty import fields keep saved data');
select is((select orders_count from public.shop_customers where phone = '+201111111111'), 0, 'imported customer has no orders');

select tests.logout();
insert into tests.ids select 'cust', id from public.shop_customers where phone = '+201111111111';
select tests.login_as(tests.id('shop_owner'));
select lives_ok(format($$ select public.update_shop_customer(%L, 'علي حسن', 'شارع 6') $$, tests.id('cust')), 'shop edits a customer');
select is((select name from public.shop_customers where id = tests.id('cust')), 'علي حسن', 'edit saved');
select throws_ok($$ insert into public.shop_customers (shop_id, phone) values (tests.id('shop2'), '+201000000099') $$,
  '42501', null, 'no direct inserts');
select tests.logout();

select tests.login_as(tests.id('shop2_owner'));
select is((select count(*)::int from public.shop_customers), 0, 'another shop sees none');
select throws_ok(format($$ select public.delete_shop_customer(%L) $$, tests.id('cust')), 'P0002', 'customer_not_found',
  'another shop cannot delete it');
select tests.logout();

select tests.login_as(tests.id('shop_owner'));
select lives_ok(format($$ select public.delete_shop_customer(%L) $$, tests.id('cust')), 'shop deletes its customer');
select tests.logout();

select tests.login_as(tests.id('c1'));
select throws_ok($$ select public.import_shop_customers('[]'::jsonb) $$, '42501', 'not_a_shop_account', 'couriers cannot import');
select tests.logout();

select * from finish();
rollback;
