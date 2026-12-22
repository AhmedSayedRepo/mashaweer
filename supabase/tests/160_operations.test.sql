begin;
select plan(65);
select tests.seed_world();

create function tests.at(p_courier text, p_lng float, p_lat float, p_age interval default '0') returns void
language sql security definer as $$
  insert into public.courier_locations (courier_id, location, updated_at)
  values (tests.id(p_courier), extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography, now() - p_age)
  on conflict (courier_id) do update set location = excluded.location, updated_at = excluded.updated_at
$$;
create function tests.board_ids() returns setof uuid language sql as $$ select id from public.courier_board() $$;
create function tests.deliver(p_order uuid) returns void language plpgsql as $$
begin
  perform tests.login_as(tests.id('c1'));
  perform public.accept_order(p_order);
  perform public.advance_order(p_order, 'picked_up');
  perform public.advance_order(p_order, 'delivered');
  perform tests.logout();
end $$;
create temp table o (name text primary key, id uuid);
grant all on o to public;

-- ------------------------------------------------ how far an order travels
insert into o select 'near', tests.place_order();
select tests.at('c1', 31.0950, 29.9760);   -- ~1 km
select tests.at('c2', 31.1270, 29.9760);   -- ~4 km
select tests.at('cfar', 31.1680, 29.9760); -- ~8 km
insert into public.push_tokens (token, user_id) values
  ('ExponentPushToken[c1]', tests.id('c1')), ('ExponentPushToken[c2]', tests.id('c2')), ('ExponentPushToken[cfar]', tests.id('cfar'));

select tests.login_as(tests.id('c1'));
select isnt_empty('select tests.board_ids()', 'a courier within 3 km sees a new order');
select tests.login_as(tests.id('c2'));
select is_empty('select tests.board_ids()', 'one 4 km away does not see it yet');
select tests.logout();
select is(public.dispatch_push_tokens((select id from o where name = 'near')), array['ExponentPushToken[c1]'],
  'and only the near one is notified');
select is(public.widen_dispatch(), 0, 'nothing to widen in the first 3 minutes');

update public.orders set requested_at = now() - interval '4 minutes' where id = (select id from o where name = 'near');
select tests.login_as(tests.id('c2'));
select isnt_empty('select tests.board_ids()', 'after 3 minutes the 4 km courier sees it');
select tests.login_as(tests.id('cfar'));
select is_empty('select tests.board_ids()', 'the 8 km one still does not');
select tests.logout();
select is(public.widened_push_tokens((select id from o where name = 'near')), array['ExponentPushToken[c2]'],
  'widening notifies only those the first round missed');
select is(public.widen_dispatch(), 1, 'the order is widened once');
select is(public.widen_dispatch(), 0, 'and not again');

select tests.at('cfar', 31.1680, 29.9760, '20 minutes');
select tests.login_as(tests.id('cfar'));
select isnt_empty('select tests.board_ids()', 'a courier whose position is old is not left without orders');
select throws_ok('select public.widen_dispatch()', '42501', null, 'users cannot run the widening');
select tests.logout();

-- ------------------------------------------------ settings
select tests.login_as(tests.id('shop_owner'));
select throws_ok('select public.admin_save_settings(3000, 5000, 180, false)', '42501', null, 'only an admin changes settings');
select tests.login_as(tests.id('admin'));
select throws_ok('select public.admin_save_settings(5000, 3000, 180, false)', 'P0001', 'invalid_setting', 'the wide circle is not smaller');
select throws_ok('select public.admin_save_settings(10, 3000, 180, false)', 'P0001', 'invalid_setting', 'no tiny circle');
select throws_ok('select public.admin_save_settings(null, 3000, 180, false)', 'P0001', 'invalid_setting', 'no empty number');
select lives_ok('select public.admin_save_settings(4500, 6000, 120, false)', 'an admin saves settings');
select tests.logout();
select is(public.setting_int('dispatch_radius_m'), 4500, 'the radius is saved');
select is(public.setting_int('dispatch_widen_after_s'), 120, 'and the wait');
select isnt_empty($$ select 1 from public.admin_actions where action = 'app_settings.update' $$, 'and it is in the admin log');

-- ------------------------------------------------ delivery code
insert into o select 'free', tests.place_order();
select tests.login_as(tests.id('c1'));
select public.accept_order((select id from o where name = 'free'));
select public.advance_order((select id from o where name = 'free'), 'picked_up');
select is((select needs_code from public.courier_board() where id = (select id from o where name = 'free')), false, 'off by default');
select lives_ok(format('select public.advance_order(%L, %L)', (select id from o where name = 'free'), 'delivered'),
  'so older apps deliver as before');

select tests.login_as(tests.id('admin'));
select public.admin_save_settings(4500, 6000, 120, true);
select tests.logout();
insert into o select 'coded', tests.place_order();
select tests.login_as(tests.id('c1'));
select public.accept_order((select id from o where name = 'coded'));
select public.advance_order((select id from o where name = 'coded'), 'picked_up');
select ok((select needs_code from public.courier_board() where id = (select id from o where name = 'coded')), 'the courier is told a code is needed');
select throws_ok(format('select public.advance_order(%L, %L)', (select id from o where name = 'coded'), 'delivered'),
  'P0001', 'delivery_code_required', 'and cannot deliver without it');
select throws_ok('select * from public.order_codes', '42501', null, 'nor read it');
select tests.login_as(tests.id('shop_owner'));
select matches((select delivery_code from public.shop_board() where id = (select id from o where name = 'coded')), '^[0-9]{4}$', 'the shop sees it');
select tests.logout();
select is((select delivery_code from public.public_order_track((select track_token from public.orders where id = (select id from o where name = 'coded')))),
  (select code from public.order_codes where order_id = (select id from o where name = 'coded')), 'and so does the customer');
select tests.login_as(tests.id('c2'));
select throws_ok(format('select public.deliver_order(%L, %L)', (select id from o where name = 'coded'), '0000'),
  'P0002', 'order_not_found', 'another courier cannot try codes');
select tests.logout();
update public.order_codes set code = '1234' where order_id = (select id from o where name = 'coded');
select tests.login_as(tests.id('c1'));
select is(public.deliver_order((select id from o where name = 'coded'), '9999'), 'wrong', 'a wrong code is refused');
select is(public.deliver_order((select id from o where name = 'coded'), null), 'wrong', 'so is none');
select is(public.deliver_order((select id from o where name = 'coded'), ' 1234 '), 'ok', 'the right one delivers');
select is((select status::text from public.orders where id = (select id from o where name = 'coded')), 'delivered', 'the order is delivered');
select tests.logout();

insert into o select 'guessed', tests.place_order();
update public.order_codes set code = '1234' where order_id = (select id from o where name = 'guessed');
select tests.login_as(tests.id('c1'));
select public.accept_order((select id from o where name = 'guessed'));
select throws_ok(format('select public.deliver_order(%L, %L)', (select id from o where name = 'guessed'), '1234'),
  'P0001', 'invalid_status_transition', 'no delivery before the pick-up');
select public.advance_order((select id from o where name = 'guessed'), 'picked_up');
select public.deliver_order((select id from o where name = 'guessed'), '000' || i) from generate_series(1, 4) i;
select is(public.deliver_order((select id from o where name = 'guessed'), '0005'), 'locked', 'the fifth wrong code locks it');
select is(public.deliver_order((select id from o where name = 'guessed'), '1234'), 'locked', 'even for the right one');
select tests.login_as(tests.id('admin'));
select lives_ok(format('select public.admin_complete_order(%L)', (select id from o where name = 'guessed')), 'the admin can still close it');
select public.admin_save_settings(4500, 6000, 120, false);
select tests.logout();

-- ------------------------------------------------ rating the courier
select tests.login_as(tests.id('shop_owner'));
select lives_ok(format('select public.rate_courier(%L, 4, %L)', (select id from o where name = 'free'), 'كويس'), 'the shop rates a delivery');
select lives_ok(format('select public.rate_courier(%L, 5)', (select id from o where name = 'free')), 'and may change it');
select is((select my_rating::int from public.shop_board() where id = (select id from o where name = 'free')), 5, 'the board shows it');
select throws_ok(format('select public.rate_courier(%L, 6)', (select id from o where name = 'free')), 'P0001', 'invalid_rating', 'one to five only');
select throws_ok(format('select public.rate_courier(%L, 5)', (select id from o where name = 'near')), 'P0001', 'order_not_delivered', 'only after delivery');
select tests.login_as(tests.id('shop2_owner'));
select throws_ok(format('select public.rate_courier(%L, 1)', (select id from o where name = 'free')), 'P0002', 'order_not_found', 'not another shop''s order');
select is_empty('select * from public.courier_ratings', 'nor read its ratings');
select tests.login_as(tests.id('c1'));
select is_empty('select * from public.courier_ratings', 'a courier cannot see who rated them');
select is((select ratings from public.my_courier_rating()), 1, 'only how many');
select tests.login_as(tests.id('admin'));
select is((select average from public.admin_courier_ratings() where courier_id = tests.id('c1')), 5.0, 'the admin sees the average');
select tests.logout();

-- ------------------------------------------------ the shop's months
select tests.login_as(tests.id('shop_owner'));
select results_eq('select delivered, fees_egp from public.shop_month_summary()', $$ values (3, 75.00::numeric) $$, 'this month in one row');
select tests.login_as(tests.id('shop2_owner'));
select is_empty('select * from public.shop_month_summary()', 'another shop has its own');

-- ------------------------------------------------ complaints and help
select tests.login_as(tests.id('shop_owner'));
select lives_ok(format('select public.open_ticket(%L, %L, %L)', 'complaint', 'الطيار اتأخر', (select id from o where name = 'free')), 'a shop complains about its order');
select throws_ok($$ select public.open_ticket('complaint', '  ') $$, 'P0001', 'ticket_empty', 'not an empty one');
select tests.login_as(tests.id('shop2_owner'));
select throws_ok(format('select public.open_ticket(%L, %L, %L)', 'complaint', 'x y z', (select id from o where name = 'free')), 'P0002', 'order_not_found', 'not about another shop''s order');
select is_empty('select * from public.support_tickets', 'and cannot read others'' complaints');
select public.open_ticket('other', 'سؤال ' || i) from generate_series(1, 5) i;
select throws_ok($$ select public.open_ticket('other', 'كمان') $$, 'P0001', 'too_many_tickets', 'five open at a time');
select throws_ok(format('select public.admin_answer_ticket(%L, %L, true)', gen_random_uuid(), 'x'), '42501', null, 'only admins answer');
select tests.login_as(tests.id('admin'));
select lives_ok($$ select public.admin_answer_ticket((select id from public.support_tickets where kind = 'complaint'), 'هنكلمه', true) $$, 'the admin answers');
select tests.login_as(tests.id('shop_owner'));
select results_eq('select reply, status from public.support_tickets', $$ values ('هنكلمه', 'closed') $$, 'the shop reads the answer');

-- ------------------------------------------------ zones
select throws_ok($$ select public.admin_save_zone(null, 'الهرم', true, null) $$, '42501', null, 'only an admin adds a zone');
select tests.login_as(tests.id('admin'));
select lives_ok($$ select public.admin_save_zone(null, 'الهرم', true, null) $$, 'the admin adds one');
select throws_ok($$ select public.admin_save_zone(null, 'الهرم', true, null) $$, 'P0001', 'zone_exists', 'names are unique');
select public.admin_save_zone(tests.id('zone'), 'حدائق الأهرام', true,
  '{"type":"Polygon","coordinates":[[[31.08,29.97],[31.0875,29.97],[31.0875,29.99],[31.08,29.99],[31.08,29.97]]]}');
select is((select shops_outside from public.admin_zones() where id = tests.id('zone')), 1, 'shops outside the border are counted');
select throws_ok(format('select public.admin_save_zone(%L, %L, true, %L)', tests.id('zone'), 'حدائق الأهرام',
  '{"type":"Polygon","coordinates":[[[31.08,29.97],[31.09,29.99],[31.09,29.97],[31.08,29.99],[31.08,29.97]]]}'), 'P0001', 'invalid_boundary', 'a crossed border is refused');

-- ------------------------------------------------ erasing an account
select throws_ok(format('select public.admin_erase_user(%L)', tests.id('shop_owner')), 'P0001', 'account_has_open_orders', 'not with an order on the road');
select public.cancel_order((select id from o where name = 'near'));
select lives_ok(format('select public.admin_erase_user(%L)', tests.id('shop_owner')), 'then it is erased');
select tests.logout();
select is((select concat(p.full_name, p.phone, s.phone, u.phone) from public.profiles p join public.shops s on s.owner_id = p.id join auth.users u on u.id = p.id
  where p.id = tests.id('shop_owner')), 'حساب ممسوح', 'no name or phone is left');
select is((select count(*)::int from public.order_contacts c join public.orders x on x.id = c.order_id where x.shop_id = tests.id('shop')), 0, 'nor its customers');

select is_empty($$ select 1 from public.admin_actions where details::text like '%صيدلية الهرم%' $$, 'and the admin log does not keep the name');

select * from finish();
rollback;
