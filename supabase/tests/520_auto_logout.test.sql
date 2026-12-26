begin;
select plan(7);
select tests.seed_world();

select tests.login_as(tests.id('shop_owner'));
select is((select value ->> 'idle_min' from public.app_settings where key = 'auto_logout'), '60', 'an app reads the setting, an hour at first');
select throws_ok('select public.admin_save_auto_logout(false, false, false, 60, 0, 6)', '42501', null, 'a shop cannot change it');
select tests.logout();
select tests.login_as(tests.id('admin'));
select throws_ok('select public.admin_save_auto_logout(true, true, true, 4, 0, 6)', 'P0001', 'invalid_auto_logout', 'not under five minutes');
select throws_ok('select public.admin_save_auto_logout(true, true, true, 60, 24, 6)', 'P0001', 'invalid_auto_logout', 'an hour is 0 to 23');
select throws_ok('select public.admin_save_auto_logout(null, true, true, 60, 0, 6)', 'P0001', 'invalid_auto_logout', 'every part is given');
select lives_ok('select public.admin_save_auto_logout(false, true, true, 30, 1, 5)', 'the admin changes it');
select is((select value from public.app_settings where key = 'auto_logout'),
  '{"shop": false, "courier": true, "admin": true, "idle_min": 30, "from": 1, "to": 5}'::jsonb, 'and it is saved');
select tests.logout();

select * from finish();
rollback;
