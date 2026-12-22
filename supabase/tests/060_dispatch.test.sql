begin;
select plan(27);
select tests.seed_world();

-- Courier name at registration
select tests.login_as(tests.create_user('+201000000015', 'courier'));
select lives_ok(format($$ select public.register_courier('ق ر 1', %L) $$, tests.id('zone')), 'courier registers');
select lives_ok($$ update public.profiles set full_name = 'أحمد علي' where id = auth.uid() $$, 'courier saves a name');
select is((select full_name from public.profiles where id = auth.uid()), 'أحمد علي', 'name is saved');
select tests.logout();

-- The apps can't read where an order goes from the table.
create function tests.drop_points() returns table (dropoff_address text, dropoff_location extensions.geography, requested_at timestamptz)
language sql security definer as $$ select dropoff_address, dropoff_location, requested_at from public.orders $$;
grant execute on function tests.drop_points() to public;

-- request_courier without a pin uses the shop location
select tests.login_as(tests.id('shop_owner'));
select lives_ok($$ select public.request_courier('شارع 9', '01234567890', 30) $$, 'shop requests a courier without a pin');
select is((select extensions.st_astext(dropoff_location::extensions.geometry) from tests.drop_points() order by requested_at desc limit 1),
  'POINT(31.085 29.976)', 'drop-off falls back to the shop location');
select lives_ok($$ select public.request_courier('شارع 10', '01234567890', 30, 0, '', '', 29.98, 31.09) $$,
  'shop requests a courier with a pin');
select is((select extensions.st_astext(dropoff_location::extensions.geometry) from tests.drop_points() where dropoff_address = 'شارع 10'),
  'POINT(31.09 29.98)', 'pin is used when given');
select is((select count(*)::int from public.shop_board()), 2, 'shop board lists the shop''s orders');
select is((select customer_phone from public.shop_board() where dropoff_address = 'شارع 9'), '01234567890',
  'shop board shows the customer phone to the shop');
select tests.logout();

select tests.login_as(tests.id('shop2_owner'));
select is((select count(*)::int from public.shop_board()), 0, 'another shop sees none of them');
select tests.logout();

insert into tests.ids select 'o9', id from public.orders where dropoff_address = 'شارع 9';

-- Courier board
select tests.login_as(tests.id('c1'));
select is((select count(*)::int from public.courier_board()), 2, 'courier sees open orders in the zone');
select is((select count(*)::int from public.courier_board() where customer_phone is not null), 0,
  'no customer phone before accepting');
select is((select shop_name from public.courier_board() limit 1), 'صيدلية الهرم', 'board carries the shop name');
select lives_ok(format('select public.accept_order(%L)', tests.id('o9')), 'courier accepts');
select is((select customer_phone from public.courier_board() where id = tests.id('o9')), '01234567890',
  'customer phone shows once accepted');
select ok((select mine from public.courier_board() where id = tests.id('o9')), 'board marks the order as mine');
select tests.logout();

select tests.login_as(tests.id('shop_owner'));
select is((select courier_name from public.shop_board() where id = tests.id('o9')), 'محمود',
  'shop sees the courier name');
select tests.logout();

select tests.login_as(tests.id('cother'));
select is((select count(*)::int from public.courier_board()), 0, 'courier from another zone sees nothing');
select tests.logout();

-- Must be on shift to accept
select tests.login_as(tests.id('c2'));
select lives_ok($$ select public.set_courier_availability(false) $$, 'c2 ends shift');
select throws_ok(format('select public.accept_order(%L)', (select id from public.orders where dropoff_address = 'شارع 10')),
  'P0001', 'courier_not_available', 'off-shift courier cannot accept');
select tests.logout();

-- Push tokens and dispatch targets
select tests.login_as(tests.id('c1'));
select throws_ok($$ select public.register_push_token('nope') $$, '22023', 'invalid_push_token', 'bad token rejected');
select lives_ok($$ select public.register_push_token('ExponentPushToken[c1]') $$, 'courier registers a push token');
select tests.logout();
select tests.login_as(tests.id('c2'));
select lives_ok($$ select public.register_push_token('ExponentPushToken[c2]') $$, 'off-shift courier registers too');
select tests.logout();
select is(public.dispatch_push_tokens((select id from public.orders where dropoff_address = 'شارع 10')),
  array['ExponentPushToken[c1]'], 'only on-shift couriers in the zone are notified');

-- Admin role fix
select tests.login_as(tests.id('admin'));
select lives_ok(format($$ select public.admin_set_user_role(%L, 'courier') $$, tests.create_user('+201000000016', 'shop')),
  'admin turns an empty shop account into a courier account');
select throws_ok(format($$ select public.admin_set_user_role(%L, 'courier') $$, tests.id('shop_owner')),
  'P0001', 'account_has_records', 'cannot change an account that already has a shop');
select tests.logout();
select tests.login_as(tests.id('shop_owner'));
select throws_ok(format($$ select public.admin_set_user_role(%L, 'shop') $$, tests.id('c1')),
  '42501', 'admin_only', 'only admins change account types');
select tests.logout();

select * from finish();
rollback;
