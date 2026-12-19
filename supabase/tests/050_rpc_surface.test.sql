begin;
select plan(5);
select tests.seed_world();

select tests.login_as(tests.id('shop_owner'));
select throws_ok(format('select public.courier_has_day_pass(%L)', tests.id('c1')),
  '42501', null, 'a shop cannot ask whether a courier paid today');
select throws_ok(format('select public.shop_has_active_subscription(%L)', tests.id('shop2')),
  '42501', null, 'a shop cannot ask about another shop''s subscription');
select throws_ok($$ select public.setting_int('dispatch_radius_m') $$, '42501', null, 'setting_int is internal');
select lives_ok($$ select public.create_order(31.087, 29.977, 'شارع 5', '+201234567890', 25) $$,
  'internal helpers still work inside create_order');
select tests.logout();
select is(public.cairo_today(), (now() at time zone 'Africa/Cairo')::date, 'cairo_today still works');

select * from finish();
rollback;
