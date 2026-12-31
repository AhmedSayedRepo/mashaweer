begin;
select no_plan();
select tests.seed_world();
update public.app_settings set value = '50' where key = 'late_restaurant_cut_pct';
update public.app_settings set value = '35' where key = 'late_restaurant_min';
update public.app_settings set value = '30' where key = 'delivery_fee_fixed';
-- The warning month is over.
update public.app_settings set value = '"2026-01-01"' where key = 'late_restaurant_warn_until';
create temp table o (name text primary key, id uuid);
grant all on o to public;
update public.couriers set terms_accepted_at = now(), terms_cut_pct = 50, terms_late_min = 35 where id = tests.id('c1');
update public.shops set is_restaurant = true where id = tests.id('shop2');

-- Accepted `p_accepted` minutes ago, at the restaurant `p_arrived` minutes ago (null: the phone never said),
-- the food in hand `p_picked` minutes ago, and handed over now. The price the shop's app sends is 99.
create function pg_temp.carry(p_name text, p_owner text, p_accepted integer, p_arrived integer, p_picked integer) returns void
language plpgsql as $$
declare v uuid;
begin
  perform tests.login_as(tests.id(p_owner));
  select id into v from public.request_courier(p_name, '', 99, 0, '', '', 29.977, 31.087);
  perform tests.logout();
  update public.orders set offered_to = null, offered_until = null where id = v;
  perform tests.login_as(tests.id('c1'));
  perform public.accept_order(v);
  perform public.advance_order(v, 'picked_up');
  perform tests.logout();
  update public.orders set requested_at = now() - make_interval(mins => p_accepted + 1),
         accepted_at = now() - make_interval(mins => p_accepted), picked_up_at = now() - make_interval(mins => p_picked) where id = v;
  if p_arrived is not null then
    insert into public.location_pings (order_id, courier_id, location, recorded_at)
    select v, tests.id('c1'), s.location, now() - make_interval(mins => p_arrived)
      from public.shops s join public.orders r on r.shop_id = s.id where r.id = v;
  end if;
  perform tests.login_as(tests.id('c1'));
  perform public.advance_order(v, 'delivered');
  perform tests.logout();
  insert into o values (p_name, v);
end $$;

-- 20 minutes to the restaurant, 10 waiting, 20 to the door: 40 of their own.
select pg_temp.carry('late', 'shop2_owner', 50, 30, 20);
-- 5 to the restaurant, 35 waiting, 20 to the door: 25.
select pg_temp.carry('a long wait for the food', 'shop2_owner', 60, 55, 20);
select pg_temp.carry('not a restaurant', 'shop_owner', 90, 60, 45);
-- The phone never said when they reached it: only the way to the door counts.
select pg_temp.carry('arrival unknown, in time', 'shop2_owner', 90, null, 30);

select is((select delivery_fee_egp from public.orders where id = (select id from o where name = 'late')), 30.00, 'the price is ours, not what the app sent');
select results_eq('select order_id, amount_egp, minutes, arrival_known, warning from public.late_cuts',
  $$ select id, 15.00, 40, true, false from o where name = 'late' $$,
  'half the delivery of the order the courier was late with, and nothing else');

select tests.login_as(tests.id('c1'));
select results_eq('select shop_id, amount_egp from public.courier_late_cuts()', $$ values (tests.id('shop2'), 15.00) $$, 'the courier sees what they owe it');
select lives_ok($$ select public.set_courier_availability(false) $$, 'and it doesn''t hold the shift');
select throws_ok($$ select * from public.late_cuts $$, '42501', null, 'the table itself is closed');
select throws_ok($$ select * from public.admin_late_orders() $$, '42501', 'admin_only', 'the list of late orders is the admin''s');
select tests.login_as(tests.id('shop_owner'));
select is_empty('select * from public.shop_late_cuts()', 'another shop sees nothing');
select throws_ok(format('select public.shop_receive_late_cuts(array[%L]::uuid[])', (select id from o where name = 'late')), 'P0002', 'order_not_found', 'nor takes it');
select tests.login_as(tests.id('shop2_owner'));
select is((select amount_egp from public.shop_late_cuts()), 15.00, 'the restaurant sees it');
select is(public.shop_receive_late_cuts(array[(select id from o where name = 'late')]), 15.00, 'and says it has it');
select is(public.shop_receive_late_cuts(array[(select id from o where name = 'late')]), 0::numeric, 'once');
select tests.login_as(tests.id('c1'));
select is_empty('select * from public.courier_late_cuts()', 'nothing left to pay');
select public.set_courier_availability(true);
select tests.logout();

-- In the first month it is written down and told, and nothing is owed.
update public.app_settings set value = to_jsonb((now() + interval '20 days')::date) where key = 'late_restaurant_warn_until';
select pg_temp.carry('warned', 'shop2_owner', 45, null, 40);
select results_eq($$ select minutes, arrival_known, warning from public.late_cuts c join o on o.id = c.order_id where o.name = 'warned' $$,
  $$ values (40, false, true) $$, 'a warning');
select tests.login_as(tests.id('c1'));
select is_empty('select * from public.courier_late_cuts()', 'the courier owes nothing for it');
select tests.login_as(tests.id('shop2_owner'));
select is_empty('select * from public.shop_late_cuts() where received_at is null', 'the restaurant is owed nothing');
select throws_ok(format('select public.shop_receive_late_cuts(array[%L]::uuid[])', (select id from o where name = 'warned')), 'P0002', 'order_not_found', 'and can''t take it');
select tests.login_as(tests.id('admin'));
select is((select count(*)::int from public.admin_late_orders()), 2, 'the admin sees every late one');
select tests.logout();
update public.app_settings set value = '"2026-01-01"' where key = 'late_restaurant_warn_until';

-- A courier who never agreed to the terms loses nothing.
update public.couriers set terms_cut_pct = null, terms_late_min = null where id = tests.id('c1');
select pg_temp.carry('no terms', 'shop2_owner', 45, null, 40);
select is((select count(*)::int from public.late_cuts), 2, 'no agreement, no deduction');

-- Nor with no minutes set.
update public.couriers set terms_cut_pct = 50, terms_late_min = 35 where id = tests.id('c1');
update public.app_settings set value = '0' where key = 'late_restaurant_min';
select pg_temp.carry('switched off', 'shop2_owner', 45, null, 40);
select is((select count(*)::int from public.late_cuts), 2, 'no minutes, no deduction');

select * from finish();
rollback;
