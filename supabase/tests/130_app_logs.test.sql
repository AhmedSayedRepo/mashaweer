begin;
select plan(22);
select tests.seed_world();

-- Signed out: sign-in problems must be recordable.
set local role anon;
select is(public.log_events('{"app":"shop","session":"s1","install":"i1","version":"1.0.0"}',
  '[{"level":"error","event":"net.error","message":"no network"}]'), 1, 'a signed-out app can log');
select throws_ok($$ select * from public.app_logs $$, '42501', null, 'but cannot read logs');
select throws_ok($$ insert into public.app_logs (occurred_at, app, level, event) values (now(), 'shop', 'info', 'x') $$,
  '42501', null, 'and cannot write to the table directly');
select throws_ok($$ select * from public.admin_log_problems(now()) $$, '42501', null, 'or list problems');
reset role;

select tests.login_as(tests.id('c1'));
select is(public.log_events('{"app":"courier","session":"s2","install":"i2"}', format('[
  {"level":"error","event":"api.accept_order","message":"failed for order 11111111-2222-3333-4444-555555555555 after 120 ms","at":"%s"},
  {"level":"error","event":"api.accept_order","message":"failed for order 99999999-2222-3333-4444-555555555555 after 95 ms","data":{"repeated":3},"session":"s-old"},
  {"level":"info","event":"tap","message":"accept","at":"2001-01-01T00:00:00Z"},
  {"level":"info","event":"tap","message":"bad clock","at":"not a date"},
  {"level":"loud","event":"x"}, {"level":"info"}, 7]', (now() - interval '2 hours')::text)::jsonb), 4, 'valid events are kept, bad ones skipped');
select is(public.log_events('{"app":"other"}', '[{"level":"info","event":"x"}]'), 0, 'an unknown app is ignored');
select is(public.log_events('{"app":"server"}', '[{"level":"info","event":"x"}]'), 0, 'an app cannot pose as the server');
select is(public.log_events('{"app":"shop"}', '{"level":"info"}'), 0, 'a non-array is ignored');
select is(public.log_events(null, null), 0, 'nulls are ignored');
select is((select count(*) from public.app_logs), 0::bigint, 'a courier sees no logs, even their own');
select throws_ok($$ select * from public.admin_log_problems(now()) $$, '42501', 'admin_only', 'or problems');
select throws_ok($$ select public.purge_app_logs() $$, '42501', null, 'or the cleanup');
select tests.logout();

select tests.login_as(tests.id('admin'));
select is((select count(*) from public.app_logs where user_id = tests.id('c1')), 4::bigint, 'the admin sees them, tied to the courier');
select ok((select bool_and(occurred_at > now() - interval '1 minute') from public.app_logs where event = 'tap'),
  'a wrong phone clock falls back to the server time');
select is((select session_id from public.app_logs where data ? 'repeated'), 's-old', 'an event can belong to the previous session (crashes)');
select results_eq($$ select times, people from public.admin_log_problems(now() - interval '1 day', 'courier') $$,
  $$ values (5::bigint, 1::bigint) $$, 'the same failure on different orders is one problem, repeats counted');
select tests.logout();

-- Limits
update public.app_settings set value = '5' where key = 'log_max_per_user_hour';
select tests.login_as(tests.id('c1'));
select is(public.log_events('{"app":"courier"}', '[{"level":"info","event":"a"},{"level":"info","event":"b"}]'), 1, 'the hourly cap cuts a batch');
select is(public.log_events('{"app":"courier"}', '[{"level":"info","event":"a"}]'), 0, 'and then refuses quietly');
select tests.logout();

-- Retention
update public.app_logs set created_at = now() - interval '20 days';
select public.purge_app_logs();
select is((select count(*) from public.app_logs where level = 'info'), 0::bigint, 'old info is deleted');
select is((select count(*) from public.app_logs where level = 'error'), 3::bigint, 'problems are kept longer');

-- Server
insert into public.outbound_messages (order_id, template, to_phone) values (tests.place_order(), 't', '+201234567890');
update public.outbound_messages set status = 'failed', error = 'template paused' where template = 't';
select is((select message from public.app_logs where event = 'whatsapp.failed'), 'template paused', 'a refused WhatsApp message is logged');
select ok((select position('+20' in data::text) = 0 from public.app_logs where event = 'whatsapp.failed'), 'without the phone number');

select * from finish();
rollback;
