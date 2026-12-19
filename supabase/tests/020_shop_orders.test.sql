begin;
select plan(11);
select tests.seed_world();

-- Happy path
select lives_ok($$ select tests.place_order() $$, 'active shop with subscription can create an order');
select is((select status::text from public.orders limit 1), 'requested', 'new order is requested');
select is((select count(*)::int from public.order_events), 1, 'creation logged in order_events');

-- Visibility between shops
select tests.login_as(tests.id('shop2_owner'));
select is((select count(*)::int from public.orders), 0, 'another shop cannot see the order');
select is((select count(*)::int from public.order_contacts), 0, 'another shop cannot see the customer phone');
select tests.logout();

select tests.login_as(tests.id('shop_owner'));
select is((select count(*)::int from public.order_contacts), 1, 'the shop sees its customer phone');
select tests.logout();

-- Expired subscription
update public.subscriptions set ends_on = public.cairo_today() - 1, starts_on = public.cairo_today() - 31
 where shop_id = tests.id('shop');
select tests.login_as(tests.id('shop_owner'));
select throws_ok($$ select public.create_order(31.08, 29.97, 'x', '+20100', 20) $$,
  'P0001', 'subscription_inactive', 'expired subscription cannot order');
select tests.logout();

-- Suspended shop
update public.subscriptions set ends_on = public.cairo_today() + 10 where shop_id = tests.id('shop');
update public.shops set status = 'suspended' where id = tests.id('shop');
select tests.login_as(tests.id('shop_owner'));
select throws_ok($$ select public.create_order(31.08, 29.97, 'x', '+20100', 20) $$,
  'P0001', 'shop_not_active', 'suspended shop cannot order');
select tests.logout();
update public.shops set status = 'active' where id = tests.id('shop');

-- Empty address rejected
select tests.login_as(tests.id('shop_owner'));
select throws_ok($$ select public.create_order(31.08, 29.97, '   ', '+20100', 20) $$,
  '23514', null, 'blank address is rejected');

-- Cancel: allowed while requested, refused once picked up
select lives_ok($$ select public.cancel_order((select id from public.orders limit 1)) $$,
  'shop can cancel a requested order');
select tests.logout();

-- Courier cannot cancel
select tests.login_as(tests.id('c1'));
select throws_ok($$ select public.cancel_order((select id from public.orders where shop_id = tests.id('shop') limit 1)) $$,
  'P0002', 'order_not_found', 'a courier cannot cancel a shop order');
select tests.logout();

select * from finish();
rollback;
