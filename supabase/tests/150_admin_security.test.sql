begin;
select plan(27);
select tests.seed_world();

create function tests.set_aal(p text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('aal', p)::text, true) $$;

-- ------------------------------------------------- two-step sign-in
select tests.login_as(tests.id('admin'));
select tests.set_aal('aal1');
select ok(public.is_admin(), 'an admin who did not turn on the second step gets in with the password');
select tests.logout();
insert into auth.mfa_factors (user_id, status) values (tests.id('admin'), 'unverified');
select tests.login_as(tests.id('admin'));
select ok(public.is_admin(), 'a set-up that was never finished locks nobody out');
select tests.logout();
update auth.mfa_factors set status = 'verified';
select tests.login_as(tests.id('admin'));
select ok(not public.is_admin(), 'once it is on, the password alone is not enough');
select is((select count(*)::int from public.shops), 0, 'so no shops are visible');
select throws_ok(format('select public.admin_set_shop_status(%L, %L)', tests.id('shop'), 'suspended'), '42501', 'admin_only', 'and no admin action works');
select is((select role::text from public.profiles where id = tests.id('admin')), 'admin', 'but the app can still tell it is an admin, to ask for the code');
select set_config('request.jwt.claims', '', true);
select ok(not public.is_admin(), 'a token that does not say how they signed in is not enough either');
select tests.set_aal('aal2');
select ok(public.is_admin(), 'with the code they are in');
select tests.logout();
select tests.login_as(tests.id('c1'));
select ok(not public.is_admin(), 'a second step does not make a courier an admin');
select tests.logout();

-- ------------------------------------------------- the admin's log
insert into tests.ids values ('o1', tests.place_order());
select is((select count(*)::int from public.admin_actions), 0, 'what shops do is not in it');
select tests.login_as(tests.id('admin'));
select public.admin_set_shop_status(tests.id('shop'), 'suspended');
select public.admin_set_shop_status(tests.id('shop'), 'suspended');
select public.admin_assign_order(tests.id('o1'), tests.id('c1'));
select public.admin_reassign_order(tests.id('o1'), tests.id('c1'), tests.id('c2'));
select public.cancel_order(tests.id('o1'));
select public.record_subscription_payment(tests.id('shop'), 2500, '2030-01-01', '2030-01-30', 'cash');
select public.record_day_pass(tests.id('c1'), 50, 'cash', '2030-01-01');
select public.admin_set_user_role(tests.create_user('+201000000099', 'shop'), 'courier');
select is((select count(*)::int from public.admin_actions where action = 'shops.update'), 1, 'suspending a shop is recorded once, repeating it is not');
select is((select details from public.admin_actions where action = 'shops.update'),
  '{"status": ["active", "suspended"]}'::jsonb, 'with the value before and after');
select is((select count(*)::int from public.admin_actions where action = 'orders.update'), 3, 'assigning, moving and cancelling an order');
select is((select count(*)::int from public.admin_actions where action in ('subscriptions.insert', 'courier_day_passes.insert')), 2, 'both kinds of money');
select is((select details ->> 'amount_egp' from public.admin_actions where action = 'subscriptions.insert'), '[null, 2500.00]', 'with the amount');
select is((select count(*)::int from public.admin_actions where action = 'profiles.update'), 1, 'and changing an account''s type');
select is((select count(distinct actor_id)::int from public.admin_actions), 1, 'all under the admin''s name');
select throws_ok($$ delete from public.admin_actions $$, '42501', null, 'an admin cannot delete from it');
select throws_ok($$ update public.admin_actions set action = 'x' $$, '42501', null, 'or change it');
select throws_ok($$ insert into public.admin_actions (action) values ('x') $$, '42501', null, 'or write to it');
select ok((select count(*) > 0 and bool_and(target_name <> '') from public.admin_action_log(100)), 'the list names what each action was on');
select tests.logout();
select tests.login_as(tests.id('c1'));
select is((select count(*)::int from public.admin_actions), 0, 'a courier sees none of it');
select throws_ok($$ select * from public.admin_action_log(100) $$, '42501', 'admin_only', 'or the list');
select tests.logout();

-- ------------------------------------------------- signed-out logging
set local role anon;
select public.log_events('{"app":"shop"}', jsonb_build_array(jsonb_build_object('level', 'warn', 'event', 'big', 'data', jsonb_build_object('x', repeat('a', 3000)))));
reset role;
select is((select data from public.app_logs where event = 'big'), '{"dropped": "too_big"}'::jsonb, 'signed-out senders get less room per event');
select tests.login_as(tests.id('c1'));
select public.log_events('{"app":"courier"}', jsonb_build_array(jsonb_build_object('level', 'warn', 'event', 'big2', 'data', jsonb_build_object('x', repeat('a', 3000)))));
select tests.logout();
select ok((select data ? 'x' from public.app_logs where event = 'big2'), 'signed-in ones keep theirs');
update public.app_settings set value = '0' where key = 'log_max_table_mb';
set local role anon;
select is(public.log_events('{"app":"shop"}', '[{"level":"warn","event":"x"}]'), 0, 'a full table takes nothing from signed-out senders');
reset role;
select ok(not has_function_privilege('anon', 'public.admin_action_log(integer)', 'execute'), 'signed out: no admin log');

select * from finish();
rollback;
