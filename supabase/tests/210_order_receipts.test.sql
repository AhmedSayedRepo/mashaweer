begin;
select plan(35);
select tests.seed_world();
insert into tests.ids values ('order', tests.place_order()), ('other', tests.place_order('shop2_owner'));
create function tests.file(p_order text) returns text language sql stable as $$ select tests.id(p_order) || '/receipt' $$;
create function tests.upload(p_order text) returns text language sql stable as $$
  select format('insert into storage.objects (bucket_id, name) values (''order-receipts'', %L)', tests.file(p_order)) $$;
create function tests.attach(p_order text) returns text language sql stable as $$
  select format('select public.attach_order_receipt(%L)', tests.id(p_order)) $$;
create function tests.receipts() returns integer language sql stable as $$
  select count(*)::int from storage.objects where bucket_id = 'order-receipts' $$;
create function tests.token(p_order text) returns text language sql stable security definer as $$
  select track_token from public.orders where id = tests.id(p_order) $$;
grant execute on all functions in schema tests to public;

select is((select public from storage.buckets where id = 'order-receipts'), false, 'the photos are private');

-- Before anyone accepts, a courier who sees the open order can't add to it.
select tests.login_as(tests.id('c1'));
select throws_ok(tests.upload('order'), '42501', null, 'no photo before accepting');
select lives_ok(format('select public.accept_order(%L)', tests.id('order')), 'the courier accepts');
select throws_ok(tests.attach('order'), 'P0001', 'invalid_document', 'nothing to attach before the photo is uploaded');
select is((select has_receipt from public.courier_board() where id = tests.id('order')), false, 'the courier sees that it is missing');
select throws_ok(format('insert into storage.objects (bucket_id, name) values (''order-receipts'', %L)', tests.id('order') || '/other'),
  '42501', null, 'one photo for an order, in its own place');
select throws_ok(tests.upload('other'), '42501', null, 'not on an order of someone else');
select throws_ok(tests.attach('other'), 'P0002', 'order_not_found', 'nor attached to it');
select tests.logout();
select tests.login_as(tests.id('c2'));
select throws_ok(tests.upload('order'), '42501', null, 'another courier can''t add the photo');
select tests.logout();
select tests.login_as(tests.id('shop_owner'));
select throws_ok(tests.upload('order'), '42501', null, 'nor can the shop');
select tests.logout();

select tests.login_as(tests.id('c1'));
select lives_ok(tests.upload('order'), 'the courier uploads the photo');
select lives_ok(tests.attach('order'), 'and attaches it');
select lives_ok(format('update storage.objects set created_at = now() where name = %L', tests.file('order')), 'and may take it again');
select is((select has_receipt from public.courier_board() where id = tests.id('order')), true, 'the courier sees that it is there');
select is(tests.receipts(), 1, 'and can open it');
select tests.logout();

-- Who can open it.
select tests.login_as(tests.id('shop_owner'));
select is(tests.receipts(), 1, 'the shop opens it');
select is((select has_receipt from public.shop_board() where id = tests.id('order')), true, 'and its board says so');
select isnt((select receipt_at from public.orders where id = tests.id('order')), null, 'with the time');
select tests.logout();
select tests.login_as(tests.id('admin'));
select is(tests.receipts(), 1, 'the admin opens it');
select tests.logout();
select tests.login_as(tests.id('shop2_owner'));
select is(tests.receipts(), 0, 'another shop doesn''t');
select tests.logout();
select tests.login_as(tests.id('c2'));
select is(tests.receipts(), 0, 'another courier doesn''t');
select tests.logout();
set local role anon;
select is(tests.receipts(), 0, 'nor does someone without an account');
select throws_ok($$ select public.order_receipt_file('x') $$, '42501', null, 'who can''t ask where the file is either');
select is((select has_receipt from public.public_order_track(tests.token('order'))), true, 'the customer''s page knows that there is one');
reset role;

-- The function behind the customer's page.
set local role service_role;
select is(public.order_receipt_file(tests.token('order')), tests.file('order'), 'the customer''s link leads to the photo');
select is(public.order_receipt_file(tests.token('other')), null, 'not when there is none');
select is(public.order_receipt_file(repeat('0', 32)), null, 'nor with a wrong link');
reset role;
update public.orders set status = 'delivered', picked_up_at = now(), delivered_at = now() - interval '25 hours' where id = tests.id('order');
set local role service_role;
select is(public.order_receipt_file(tests.token('order')), null, 'and it stops with the link, a day after delivery');
reset role;

-- After delivery it is a record.
select tests.login_as(tests.id('c1'));
select is(tests.receipts(), 0, 'the courier no longer opens it');
select throws_ok(tests.attach('order'), 'P0002', 'order_not_found', 'nor changes it');
select results_eq(format('with u as (update storage.objects set created_at = now() where name = %L returning 1) select count(*)::int from u', tests.file('order')),
  array[0], 'nor replaces the photo');
select tests.logout();

-- Erasing the shop.
update public.orders set status = 'cancelled' where shop_id = tests.id('shop') and status = 'requested';
select tests.login_as(tests.id('shop_owner'));
select results_eq($$ with d as (delete from storage.objects where bucket_id = 'order-receipts' returning 1) select count(*)::int from d $$, array[0], 'a shop can''t delete the photo');
select tests.logout();
select tests.login_as(tests.id('admin'));
select results_eq($$ with d as (delete from storage.objects where bucket_id = 'order-receipts' returning 1) select count(*)::int from d $$, array[1], 'the admin can');
select lives_ok(format('select public.admin_erase_user(%L)', tests.id('shop_owner')), 'the shop is erased');
select is((select receipt_at from public.orders where id = tests.id('order')), null, 'and its orders no longer say that they have one');
select tests.logout();

select * from finish();
rollback;
