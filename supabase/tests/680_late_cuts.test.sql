begin;
select no_plan();
select tests.seed_world();
update public.app_settings set value = '50' where key = 'late_restaurant_cut_pct';
update public.app_settings set value = '20' where key = 'late_restaurant_min';
create temp table o (name text primary key, id uuid);
grant all on o to public;
update public.couriers set terms_accepted_at = now(), terms_cut_pct = 50, terms_late_min = 20 where id = tests.id('c1');
update public.shops set is_restaurant = true where id = tests.id('shop2');

-- Asked for `p_asked` minutes ago and picked up `p_carried` minutes before it is handed over.
create function pg_temp.carry(p_name text, p_owner text, p_asked integer, p_carried integer) returns void
language plpgsql as $$
declare v uuid;
begin
  perform tests.login_as(tests.id(p_owner));
  select id into v from public.request_courier(p_name, '', 30, 0, '', '', 29.977, 31.087);
  perform tests.logout();
  update public.orders set offered_to = null, offered_until = null, requested_at = now() - make_interval(mins => p_asked) where id = v;
  perform tests.login_as(tests.id('c1'));
  perform public.accept_order(v);
  perform public.advance_order(v, 'picked_up');
  perform tests.logout();
  update public.orders set picked_up_at = now() - make_interval(mins => p_carried) where id = v;
  perform tests.login_as(tests.id('c1'));
  perform public.advance_order(v, 'delivered');
  perform tests.logout();
  insert into o values (p_name, v);
end $$;
select pg_temp.carry('late', 'shop2_owner', 30, 25);
select pg_temp.carry('the restaurant was slow', 'shop2_owner', 60, 15);
select pg_temp.carry('not a restaurant', 'shop_owner', 45, 30);

select results_eq('select order_id, amount_egp from public.late_cuts', $$ select id, 15.00 from o where name = 'late' $$,
  'half the delivery of the order the courier was late with, and nothing else');

select tests.login_as(tests.id('c1'));
select results_eq('select shop_id, amount_egp from public.courier_late_cuts()', $$ values (tests.id('shop2'), 15.00) $$, 'the courier sees what they owe it');
select lives_ok($$ select public.set_courier_availability(false) $$, 'and it doesn''t hold the shift');
select throws_ok($$ select * from public.late_cuts $$, '42501', null, 'the table itself is closed');
select tests.login_as(tests.id('shop_owner'));
select is_empty('select * from public.shop_late_cuts()', 'another shop sees nothing');
select throws_ok(format('select public.shop_receive_late_cuts(array[%L]::uuid[])', (select id from o where name = 'late')), 'P0002', 'order_not_found', 'nor takes it');
select tests.login_as(tests.id('shop2_owner'));
select is((select amount_egp from public.shop_late_cuts()), 15.00, 'the restaurant sees it');
select is(public.shop_receive_late_cuts(array[(select id from o where name = 'late')]), 15.00, 'and says it has it');
select is(public.shop_receive_late_cuts(array[(select id from o where name = 'late')]), 0::numeric, 'once');
select tests.login_as(tests.id('c1'));
select is_empty('select * from public.courier_late_cuts()', 'nothing left to pay');
select tests.logout();

-- A courier who never agreed to the terms loses nothing.
update public.couriers set terms_cut_pct = null, terms_late_min = null where id = tests.id('c1');
select tests.login_as(tests.id('c1'));
select public.set_courier_availability(true);
select tests.logout();
select pg_temp.carry('no terms', 'shop2_owner', 45, 30);
select is((select count(*)::int from public.late_cuts), 1, 'no agreement, no deduction');

-- Nor with no minutes set.
update public.couriers set terms_cut_pct = 50, terms_late_min = 20 where id = tests.id('c1');
update public.app_settings set value = '0' where key = 'late_restaurant_min';
select pg_temp.carry('switched off', 'shop2_owner', 45, 30);
select is((select count(*)::int from public.late_cuts), 1, 'no minutes, no deduction');

select * from finish();
rollback;
