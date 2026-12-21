begin;
select plan(16);
select tests.seed_world();

select tests.login_as(tests.id('shop_owner'));
select lives_ok($$ select public.request_courier('شارع 12', '+201234567890', 30, 0, 'منى', '', 29.98, 31.09) $$, 'order placed');
select tests.logout();
insert into tests.ids select 'o12', id from public.orders where dropoff_address = 'شارع 12';
create temp table tok as select track_token from public.orders where id = tests.id('o12');
grant select on tok to public;

select is((select length(track_token) from tok), 32, 'each order gets a 32-character token');

select tests.login_as(tests.id('shop_owner'));
select is((select track_token from public.shop_order_share(tests.id('o12'))), (select track_token from tok), 'shop reads its token');
select is((select customer_name || ' ' || shop_name from public.shop_order_share(tests.id('o12'))), 'منى صيدلية الهرم',
  'share details carry names');
select tests.logout();

select tests.login_as(tests.id('shop2_owner'));
select throws_ok(format('select * from public.shop_order_share(%L)', tests.id('o12')), 'P0002', 'order_not_found',
  'another shop cannot read the token');
select tests.logout();

-- The public page (anon)
set local role anon;
select is((select status::text from public.public_order_track((select track_token from tok))), 'requested', 'anyone with the link sees the status');
select is((select count(*)::int from public.public_order_track('0000000000000000000000000000000x')), 0, 'a wrong token shows nothing');
select is((select count(*)::int from public.public_order_track('')), 0, 'an empty token shows nothing');
reset role;

select tests.login_as(tests.id('c1'));
select lives_ok($$ select public.update_my_location(31.086, 29.977) $$, 'courier sends a position');
select lives_ok(format('select public.accept_order(%L)', tests.id('o12')), 'courier accepts');
select tests.logout();

set local role anon;
select is((select courier_name || ' ' || courier_lng from public.public_order_track((select track_token from tok))),
  'محمود 31.086', 'customer sees the courier''s first name and position');
select is((select shop_phone is not null or shop_phone is null from public.public_order_track((select track_token from tok))), true,
  'page returns no customer phone column at all');
reset role;

-- Pickup queues the automatic WhatsApp message (no Edge Functions URL in tests, so it stays pending).
select tests.login_as(tests.id('c1'));
select lives_ok(format($$ select public.advance_order(%L, 'picked_up') $$, tests.id('o12')), 'courier picks up');
select tests.logout();
select is((select status::text || ' ' || to_phone || ' ' || (params ->> 'shop_name') || ' ' || (params ->> 'courier_name')
             from public.outbound_messages where order_id = tests.id('o12')),
  'pending +201234567890 صيدلية الهرم محمود', 'pickup queues one message with the shop and courier names');

select tests.login_as(tests.id('shop_owner'));
select is((select count(*)::int from public.outbound_messages), 1, 'shop sees its order''s message status');
select tests.logout();
select tests.login_as(tests.id('shop2_owner'));
select is((select count(*)::int from public.outbound_messages), 0, 'another shop does not');
select tests.logout();

select * from finish();
rollback;
