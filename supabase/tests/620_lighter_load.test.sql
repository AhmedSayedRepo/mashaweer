begin;
select plan(12);
select tests.seed_world();
insert into tests.ids values ('old', tests.place_order()), ('unpaid', tests.place_order()), ('open', tests.place_order()), ('new', tests.place_order());

set local session_replication_role = replica;
update public.orders set status = 'delivered', courier_id = tests.id('c1'), receipt_at = now()
 where id in (tests.id('old'), tests.id('unpaid'), tests.id('new'));
update public.orders set receipt_at = now() where id = tests.id('open');
set local session_replication_role = origin;
-- The money of one delivery never came.
insert into public.order_cash (order_id, shop_id, courier_id, amount_egp, delivered_at)
values (tests.id('unpaid'), tests.id('shop'), tests.id('c1'), 100, now());

insert into storage.objects (bucket_id, name, created_at)
select 'order-receipts', tests.id(k)::text || '/' || f, now() - interval '40 days'
  from (values ('old', 'receipt'), ('old', 'transfer'), ('unpaid', 'receipt'), ('unpaid', 'transfer'), ('open', 'receipt')) v(k, f);
insert into storage.objects (bucket_id, name) values ('order-receipts', tests.id('new')::text || '/receipt');

select is((select value::text from public.app_settings where key = 'receipt_keep_days'), '10', 'photos are kept for ten days');
update public.app_settings set value = '0' where key = 'receipt_keep_days';
select is((select count(*)::int from public.expired_photos()), 0, 'and for ever when the owner says 0');
select tests.login_as(tests.id('admin'));
select throws_ok('select public.expired_photos()', '42501', null, 'an account cannot ask for the list');
select throws_ok($$ select public.forget_photos(array['x']) $$, '42501', null, 'nor forget a photo');
select tests.logout();

update public.app_settings set value = '30' where key = 'receipt_keep_days';
select set_eq('select public.expired_photos()',
  format('values (%L), (%L), (%L)', tests.id('old') || '/receipt', tests.id('old') || '/transfer', tests.id('unpaid') || '/receipt'),
  'old photos of finished orders, but not a transfer whose money is open');
update public.app_settings set value = '1' where key = 'receipt_keep_days';
select is((select count(*)::int from public.expired_photos()), 3, 'never sooner than a week');

select public.forget_photos(array[tests.id('old') || '/receipt']);
select isnt((select receipt_at from public.orders where id = tests.id('old')), null, 'a photo that is still there is not forgotten');
delete from storage.objects where name = tests.id('old') || '/receipt';
select public.forget_photos(array[tests.id('old') || '/receipt']);
select is((select receipt_at from public.orders where id = tests.id('old')), null, 'a removed receipt is no longer offered');
select isnt((select receipt_at from public.orders where id = tests.id('new')), null, 'the others stay');

select is((select count(*)::int from public.orders where id in (tests.id('old'), tests.id('unpaid'))), 2, 'the orders stay');
select is((select count(*)::int from public.order_cash where order_id = tests.id('unpaid')), 1, 'and so does the money owed');
select has_index('public', 'orders', 'orders_carried_idx', 'the carried orders are found by an index');
select * from finish();
rollback;
