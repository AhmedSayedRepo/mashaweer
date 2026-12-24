begin;
select plan(4);
select tests.seed_world();
delete from public.courier_day_passes;
create temp table o as select tests.place_order() as id;
grant all on o to public;
insert into o select tests.place_order('shop2_owner');

select tests.login_as(tests.id('admin'));
select is((select count(*) from public.unserved_orders()), 2::bigint, 'the admin sees those of every shop');
select tests.login_as(tests.id('shop_owner'));
select is((select count(*) from public.unserved_orders()), 1::bigint, 'a shop still sees only its own');
select tests.login_as(tests.id('c1'));
select is_empty('select 1 from public.unserved_orders()', 'a courier sees none');
select tests.logout();

insert into public.courier_day_passes (courier_id, pass_date, amount_egp, method, recorded_by)
values (tests.id('c1'), public.cairo_today(), 50, 'cash', tests.id('admin'));
select tests.login_as(tests.id('admin'));
select ok(not exists (select 1 from public.unserved_orders() u where u.order_id in (select id from o)),
  'and none once a courier near them can take them');
select tests.logout();
select * from finish();
rollback;
