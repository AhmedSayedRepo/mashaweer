begin;
select plan(22);
select tests.seed_world();
create temp table k (key text);
grant all on k to public;
insert into tests.ids values ('order', tests.place_order());

-- ------------------------------------------------ two subscriptions
select is((select count(*)::integer from public.subscriptions where with_relay), 0, 'what was paid before is for Mashaweer alone');
select tests.login_as(tests.id('shop_owner'));
select is(public.my_relay_plan(), false, 'the shop is told so');
select throws_ok('select public.make_relay_key()', 'P0001', 'relay_not_in_plan', 'and cannot link Relay');
select throws_ok(format($$ select public.record_subscription_payment(%L, 1, current_date, current_date, 'cash', true) $$, tests.id('shop')),
  '42501', 'admin_only', 'nor give itself the other subscription');

select tests.login_as(tests.id('admin'));
select is((public.record_subscription_payment(tests.id('shop2'), 2500, public.cairo_today(), public.cairo_today() + 29, 'cash')).with_relay, false,
  'an app from before the two subscriptions records Mashaweer alone');
select is((public.record_subscription_payment(tests.id('shop'), 3500, public.cairo_today() + 1, public.cairo_today() + 30, 'cash', true)).with_relay, true,
  'the admin records Mashaweer with Relay');
select tests.login_as(tests.id('shop_owner'));
select is(public.my_relay_plan(), false, 'which starts on its day');
select tests.logout();
update public.subscriptions set starts_on = public.cairo_today() where with_relay;
select tests.login_as(tests.id('shop_owner'));
select is(public.my_relay_plan(), true, 'from that day, also while the one before still runs');
select lives_ok('insert into k select public.make_relay_key()', 'the shop links Relay');
select tests.login_as(tests.id('shop2_owner'));
select is(public.my_relay_plan(), false, 'another shop still has Mashaweer alone');
select throws_ok('select public.make_relay_key()', 'P0001', 'relay_not_in_plan', 'and cannot link');
select tests.logout();
insert into tests.ids values ('emp', tests.create_user('+201000000021', 'shop'));
select tests.login_as(tests.id('emp'));
select throws_ok('select public.my_relay_plan()', '42501', 'not_a_shop_account', 'the plan is the owner''s to know');
select tests.logout();

-- ------------------------------------------------ it ends, and comes back
set local role anon;
select lives_ok($$ select * from public.relay_transfers((select key from k)) $$, 'Relay is let in while it is paid');
select tests.logout();
update public.subscriptions set ends_on = public.cairo_today() - 1, starts_on = public.cairo_today() - 30 where with_relay;
set local role anon;
select throws_ok($$ select * from public.relay_transfers((select key from k)) $$, 'P0001', 'relay_not_in_plan', 'the days with Relay ended: it gets no photo');
select throws_ok($$ select public.relay_transfer_result((select key from k), gen_random_uuid(), now(), 'confirmed', 1) $$, 'P0001', 'relay_not_in_plan', 'confirms nothing');
select throws_ok($$ select * from public.relay_transfers('nonsense') $$, '42501', 'not_a_relay', 'and a wrong key does not learn about any plan');
select tests.logout();
insert into public.order_transfers (order_id) values (tests.id('order'));
select throws_ok($$ select public.relay_transfer_file((select key from k), tests.id('order')) $$, 'P0001', 'relay_not_in_plan', 'nor opens one');
select ok(public.shop_has_active_subscription(tests.id('shop')), 'the shop goes on with Mashaweer alone');
select tests.login_as(tests.id('shop_owner'));
select isnt_empty('select * from public.relay_link()', 'the link is kept');
select lives_ok('select public.remove_relay_key()', 'and the owner can still remove it');
select tests.logout();

select ok(not has_function_privilege('anon', 'public.my_relay_plan()', 'execute')
  and not has_function_privilege('authenticated', 'public.shop_has_relay_plan(uuid)', 'execute')
  and not has_function_privilege('anon', 'public.record_subscription_payment(uuid,numeric,date,date,public.payment_method,boolean)', 'execute'),
  'each function is open to its own caller only');
select is((select count(*)::integer from pg_proc where proname = 'record_subscription_payment'), 1, 'one way to record a payment');
select * from finish();
rollback;
