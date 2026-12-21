begin;
select plan(9);
select tests.seed_world();

select tests.login_as(tests.id('shop_owner'));
select is((select round(lat::numeric, 4) || ',' || round(lng::numeric, 4) from public.my_shop_location()),
  '29.9760,31.0850', 'shop gets its own point');
select lives_ok($$ select public.request_courier('شارع 11', '01234567890', 30, 0, '', '', 29.98, 31.09) $$, 'order placed');
select tests.logout();
insert into tests.ids select 'o11', id from public.orders where dropoff_address = 'شارع 11';

select tests.login_as(tests.id('shop_owner'));
select is((select dropoff_lat || ',' || dropoff_lng from public.shop_order_map(tests.id('o11'))), '29.98,31.09',
  'map carries the drop-off pin');
select is((select courier_lat from public.shop_order_map(tests.id('o11'))), null, 'no courier before accepting');
select tests.logout();

select tests.login_as(tests.id('c1'));
select lives_ok($$ select public.update_my_location(31.086, 29.977) $$, 'courier sends a position');
select lives_ok(format('select public.accept_order(%L)', tests.id('o11')), 'courier accepts');
select tests.logout();

select tests.login_as(tests.id('shop_owner'));
select is((select courier_lng || ',' || courier_lat from public.shop_order_map(tests.id('o11'))), '31.086,29.977',
  'shop sees the courier on the map once accepted');
select tests.logout();

select tests.login_as(tests.id('shop2_owner'));
select throws_ok(format('select * from public.shop_order_map(%L)', tests.id('o11')), 'P0002', 'order_not_found',
  'another shop cannot open the map');
select tests.logout();

select tests.login_as(tests.id('c1'));
select is((select count(*)::int from public.my_shop_location()), 0, 'a courier has no shop point');
select tests.logout();

select * from finish();
rollback;
