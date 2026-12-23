begin;
select plan(43);
select tests.seed_world();

-- What would be sent, instead of the network.
create temp table sent (tokens text[], title text, body text, data jsonb);
grant all on sent to public;
create or replace function public.send_push(p_tokens text[], p_title text, p_body text, p_data jsonb) returns void
language plpgsql security definer as $$
begin
  if cardinality(p_tokens) > 0 then insert into pg_temp.sent values (p_tokens, p_title, p_body, p_data); end if;
end $$;
create function tests.at(p_courier text, p_lng float, p_lat float, p_age interval default '0') returns void
language sql security definer as $$
  insert into public.courier_locations (courier_id, location, updated_at)
  values (tests.id(p_courier), extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography, now() - p_age)
  on conflict (courier_id) do update set location = excluded.location, updated_at = excluded.updated_at
$$;
create function tests.expire(p_order uuid) returns void language sql security definer as $$
  update public.orders set offered_until = now() - interval '1 second' where id = p_order
$$;
insert into public.push_tokens (token, user_id) values
  ('c1', tests.id('c1')), ('c2', tests.id('c2')), ('cfar', tests.id('cfar')),
  ('owner', tests.id('shop_owner')), ('owner2', tests.id('shop2_owner')), ('admin', tests.id('admin'));
create temp table o (name text primary key, id uuid);
grant all on o to public;

-- ------------------------------------------------ nobody has a position: as before
insert into o select 'open', tests.place_order();
select is((select offered_to from public.orders where id = (select id from o where name = 'open')), null, 'with no fresh position nobody gets it alone');
select is((select cardinality(tokens) from sent), 3, 'and every courier of the zone hears at once');
update public.orders set status = 'cancelled', cancelled_at = now() - interval '3 days' where id = (select id from o where name = 'open');

-- ------------------------------------------------ the nearest first
select tests.at('c1', 31.0950, 29.9760);   -- ~1 km
select tests.at('c2', 31.1050, 29.9760);   -- ~2 km
select tests.at('cfar', 31.1680, 29.9760); -- ~8 km
truncate sent;
insert into o select 'a', tests.place_order();
select is((select offered_to from public.orders where id = (select id from o where name = 'a')), tests.id('c1'), 'the nearest courier gets it');
select is((select array_agg(tokens::text) from sent), array['{c1}'], 'and only their phone rings');
select tests.login_as(tests.id('c1'));
select ok((select offer_until > now() from public.courier_board()), 'their list says it is theirs for now');
select tests.login_as(tests.id('c2'));
select is_empty('select 1 from public.courier_board()', 'the next one does not see it');
select throws_ok(format('select public.accept_order(%L)', (select id from o where name = 'a')), 'P0001', 'offer_passed', 'nor can take it');
select tests.logout();
select is(public.advance_offers(), 0, 'an offer that still runs stays');

insert into o select 'b', tests.place_order('shop2_owner');
select is((select offered_to from public.orders where id = (select id from o where name = 'b')), tests.id('c2'), 'a second order goes to the next courier, not to the busy one');
select tests.login_as(tests.id('c2'));
select lives_ok(format('select public.accept_order(%L)', (select id from o where name = 'b')), 'who accepts it');
select public.advance_order((select id from o where name = 'b'), 'picked_up');
select public.advance_order((select id from o where name = 'b'), 'delivered');
select tests.logout();

-- ------------------------------------------------ passing it on
truncate sent;
select tests.expire((select id from o where name = 'a'));
select tests.login_as(tests.id('c2'));
select isnt_empty('select 1 from public.courier_board()', 'time is up: open to the others even before the job runs');
select tests.logout();
select is(public.advance_offers(), 1, 'the job passes it on');
select is((select offered_to from public.orders where id = (select id from o where name = 'a')), tests.id('c2'), 'to the second nearest');
select is((select array_agg(tokens::text) from sent), array['{c2}'], 'whose phone rings');
update public.orders set requested_at = now() - interval '4 minutes' where id = (select id from o where name = 'a');
select is(public.widen_dispatch(), 0, 'it does not go further while one courier has it');
truncate sent;
select tests.expire((select id from o where name = 'a'));
select is(public.advance_offers(), 1, 'nobody near is left');
select is((select offered_until from public.orders where id = (select id from o where name = 'a')), null, 'so it opens to all');
select is_empty('select 1 from sent', 'without ringing twice for those who had it');
select is(public.advance_offers(), 0, 'and the job leaves it alone');
select is(public.widen_dispatch(), 1, 'then it goes further as before');
select tests.login_as(tests.id('c1'));
select lives_ok(format('select public.accept_order(%L)', (select id from o where name = 'a')), 'the first can still take it');
select tests.logout();

-- ------------------------------------------------ turned off
select tests.login_as(tests.id('shop_owner'));
select throws_ok('select public.admin_save_automations(false, 45, 10, 30, 60, true)', '42501', null, 'only an admin changes it');
select tests.login_as(tests.id('admin'));
select throws_ok('select public.admin_save_automations(true, 5, 10, 30, 60, true)', 'P0001', 'invalid_automation', 'no offer of 5 seconds');
select lives_ok('select public.admin_save_automations(false, 45, 10, 30, 60, true)', 'the admin turns it off');
select tests.logout();
insert into o select 'off', tests.place_order();
select is((select offered_to from public.orders where id = (select id from o where name = 'off')), null, 'and orders go to everybody at once');

-- ------------------------------------------------ late orders
truncate sent;
select is(public.alert_late_orders(), 0, 'a new order is not late');
update public.orders set requested_at = now() - interval '11 minutes' where id = (select id from o where name = 'off');
select is(public.alert_late_orders(), 1, 'nobody accepted for 10 minutes');
select results_eq('select tokens::text, title, body from sent order by 1',
  $$ values ('{admin}', 'أوردر متأخر · صيدلية الهرم', 'لسه مفيش طيار قبل الأوردر بعد 10 دقايق.'),
            ('{owner}', 'أوردر متأخر', 'لسه مفيش طيار قبل الأوردر بعد 10 دقايق.') $$, 'the shop and the admin hear');
select is(public.alert_late_orders(), 0, 'once');
truncate sent;
update public.orders set accepted_at = now() - interval '31 minutes' where id = (select id from o where name = 'a');
select is(public.alert_late_orders(), 1, 'accepted and not picked up');
select is((select body from sent where tokens = '{owner}'), 'محمود قبل الأوردر من 30 دقيقة ولسه ما استلمهوش.', 'names the courier');
update public.orders set status = 'picked_up', picked_up_at = now() - interval '61 minutes' where id = (select id from o where name = 'a');
select is(public.alert_late_orders(), 1, 'and again when the delivery is late');

-- ------------------------------------------------ the day
update public.orders set status = 'delivered', delivered_at = now() where id = (select id from o where name = 'a');
truncate sent;
select is(public.send_day_summaries(now() + interval '1 minute'), 2, 'each shop with orders gets its day');
select is((select body from sent where tokens = '{owner}'), 'اتسلّم: 1 · التوصيل: 25 جنيه · تمن الطلبات: 300 جنيه', 'with its own numbers');
select is(public.send_day_summaries(now() + interval '1 minute'), 0, 'once a day');

-- ------------------------------------------------ the subscription
truncate sent;
update public.subscriptions set ends_on = public.cairo_today() + 4 where shop_id = tests.id('shop');
select is(public.remind_subscriptions(public.cairo_today()), 1, 'five days left, counting today, like the app');
select is((select tokens::text || title from sent), '{owner}اشتراكك قرّب يخلص', 'to the owner');
select is(public.remind_subscriptions(public.cairo_today()), 0, 'once');
select is(public.remind_subscriptions(public.cairo_today() + 2), 0, 'not every day');
select is(public.remind_subscriptions(public.cairo_today() + 4), 1, 'and on the last day');
insert into public.subscriptions (shop_id, amount_egp, starts_on, ends_on, method)
values (tests.id('shop2'), 2500, public.cairo_today() + 26, public.cairo_today() + 55, 'cash');
select is(public.remind_subscriptions(public.cairo_today() + 25), 0, 'a shop that renewed is left alone');

-- ------------------------------------------------ the clock and who may run it
truncate public.sent_automations;
select public.run_hourly_automations(date_trunc('day', now() at time zone 'Africa/Cairo') at time zone 'Africa/Cairo' + interval '15 hours');
select is_empty('select 1 from public.sent_automations', 'nothing at three in the afternoon');
select tests.login_as(tests.id('shop_owner'));
select throws_ok('select public.advance_offers()', '42501', null, 'users cannot run the jobs');
select tests.logout();

select * from finish();
rollback;
