begin;
select plan(57);
select tests.seed_world();
-- c1 has not paid today and is off shift.
delete from public.courier_day_passes where courier_id in (tests.id('c1'), tests.id('c2'));
update public.couriers set is_available = false where id in (tests.id('c1'), tests.id('c2'));
insert into public.admin_accounts (user_id, is_super) values (tests.id('admin'), true) on conflict (user_id) do update set is_super = true;
insert into tests.ids values ('admin2', tests.create_user('+201000000031', 'shop'));
update public.profiles set role = 'admin' where id = tests.id('admin2');
insert into tests.ids values ('p1', gen_random_uuid()), ('p2', gen_random_uuid()), ('p3', gen_random_uuid());
create function tests.fee_photo(p_courier text, p_id text) returns text language sql stable as $$
  select format('insert into storage.objects (bucket_id, name) values (''order-receipts'', %L)', 'fee/' || tests.id(p_courier) || '/' || tests.id(p_id)) $$;
create function tests.send_fee(p_id text) returns text language sql stable as $$
  select format('select public.courier_send_fee(%L)', tests.id(p_id)) $$;
create function tests.fee_state(p_id text) returns text language sql stable security definer as $$
  select state from public.fee_transfers where id = tests.id(p_id) $$;
create function tests.fee_sent(p_id text) returns timestamptz language sql stable security definer as $$
  select sent_at from public.fee_transfers where id = tests.id(p_id) $$;
create function tests.on_shift(p_courier text) returns boolean language sql stable security definer as $$
  select is_available from public.couriers where id = tests.id(p_courier) $$;
create temp table k (name text primary key, key text);
grant all on k to public;
grant execute on all functions in schema tests to public;

-- ------------------------------------------------ the settings
select tests.login_as(tests.id('admin2'));
select throws_ok($$ select public.admin_save_transfer_settings(60, '01000000000') $$, '42501', 'super_admin_only', 'only the super admin says where the money goes');
select tests.login_as(tests.id('admin'));
select throws_ok($$ select public.admin_save_transfer_settings(-1, '01000000000') $$, 'P0001', 'invalid_transfer_setting', 'no negative fee');
select throws_ok($$ select public.admin_save_transfer_settings(60, '01000000000', 'javascript:x') $$, 'P0001', 'invalid_transfer_setting', 'the link is an https one');
select lives_ok($$ select public.admin_save_transfer_settings(60, ' 01000000000 ') $$, 'the fee and the number are saved');

-- ------------------------------------------------ the courier sends the screenshot
select tests.login_as(tests.id('c1'));
select results_eq('select fee_egp, pay_number, paid, state from public.courier_fee()', $$ values (60::numeric, '01000000000', false, null::text) $$, 'the app shows the fee and where to send it');
select throws_ok(tests.send_fee('p1'), 'P0001', 'invalid_document', 'nothing to send before the upload');
select throws_ok(tests.fee_photo('c2', 'p1'), '42501', null, 'not into another courier''s folder');
select lives_ok(tests.fee_photo('c1', 'p1'), 'uploads the screenshot');
select lives_ok(tests.send_fee('p1'), 'and sends it');
select is(tests.fee_state('p1'), 'waiting', 'it waits');
select is(tests.on_shift('c1'), false, 'a screenshot alone starts nothing');
select throws_ok(tests.send_fee('p2'), 'P0001', 'fee_transfer_pending', 'one at a time');
select throws_ok($$ update public.fee_transfers set state = 'confirmed' $$, '42501', null, 'the courier cannot confirm it');
select throws_ok($$ select public.admin_confirm_fee_transfer(tests.id('p1')) $$, '42501', 'admin_only', 'by any way');
select tests.login_as(tests.id('c2'));
select is_empty('select id from public.fee_transfers', 'another courier does not see it');
select is((select count(*)::integer from storage.objects), 0, 'or the screenshot');

-- ------------------------------------------------ the admin's Relay
select tests.login_as(tests.id('admin2'));
select throws_ok('select public.make_admin_relay_key()', '42501', 'super_admin_only', 'only the super admin links it');
select tests.login_as(tests.id('admin'));
insert into k values ('admin', public.make_admin_relay_key());
select results_eq('select seen_at from public.admin_relay_link()', $$ values (null::timestamptz) $$, 'made, not yet used');
set local role anon;
select results_eq(format('select id, amount_egp from public.relay_transfers(%L)', (select key from k)), $$ values (tests.id('p1'), 60::numeric) $$, 'Relay gets the courier''s payment');
select is_empty(format('select * from public.relay_transfers(%L)', (select key from k)), 'given once');
select throws_ok('select public.relay_transfer_file(null, null)', '42501', null, 'the file''s place is only for our own function');
select tests.logout();
select is(public.relay_transfer_file((select key from k), tests.id('p1')), 'fee/' || tests.id('c1') || '/' || tests.id('p1'), 'which finds the screenshot');
set local role anon;
-- Relay's check of a key: an id that can't exist.
select throws_ok(format($$ select public.relay_transfer_result(%L, '00000000-0000-0000-0000-000000000000', now(), 'checking') $$, (select key from k)), 'P0002', 'order_not_found', 'a good key is told so');
select is(public.relay_transfer_result((select key from k), tests.id('p1'), tests.fee_sent('p1'), 'no_sms'), 'no_sms', 'no message of the bank yet');
select is(public.relay_transfer_result((select key from k), tests.id('p1'), tests.fee_sent('p1'), 'confirmed', 50), 'mismatch', 'less than the fee is not paid');
select is(public.relay_transfer_result((select key from k), tests.id('p1'), tests.fee_sent('p1'), 'confirmed', 60), 'confirmed', 'the message has the fee');
select tests.logout();
select is(tests.on_shift('c1'), true, 'the shift started by itself');
select results_eq(format('select amount_egp, method::text, recorded_by from public.courier_day_passes where courier_id = %L', tests.id('c1')),
  $$ values (60::numeric, 'instapay', null::uuid) $$, 'and the fee is recorded');
select tests.login_as(tests.id('c1'));
select results_eq('select paid, state from public.courier_fee()', $$ values (true, 'confirmed') $$, 'the app says so');
select throws_ok(tests.send_fee('p2'), 'P0001', 'fee_already_paid', 'no second payment for the day');

-- ------------------------------------------------ the admin decides what Relay could not
select tests.login_as(tests.id('c2'));
select lives_ok(tests.fee_photo('c2', 'p2'), 'another courier sends theirs');
select lives_ok(tests.send_fee('p2'), 'it waits');
select tests.login_as(tests.id('admin'));
select lives_ok($$ select public.admin_refuse_fee_transfer(tests.id('p2')) $$, 'refused: no money found');
select is(tests.on_shift('c2'), false, 'no shift');
select tests.login_as(tests.id('c2'));
select lives_ok(tests.fee_photo('c2', 'p3'), 'sends another screenshot');
select lives_ok(tests.send_fee('p3'), 'which waits too');
select tests.login_as(tests.id('admin2'));
select lives_ok($$ select public.admin_confirm_fee_transfer(tests.id('p3')) $$, 'any admin accepts it');
select is(tests.on_shift('c2'), true, 'and the shift starts');
select results_eq($$ select state, confirmed_via from public.admin_fee_transfers() where id = tests.id('p3') $$, $$ values ('confirmed', 'admin') $$, 'the list says who');
select throws_ok($$ select public.admin_refuse_fee_transfer(tests.id('p3')) $$, 'P0002', 'transfer_not_found', 'an accepted one is not taken back');

-- ------------------------------------------------ the shop's transfers page
select tests.login_as(tests.id('shop_owner'));
select throws_ok('select * from public.shop_transfers()', 'P0001', 'relay_not_in_plan', 'it comes with the plan with Relay');
select tests.logout();
update public.subscriptions set with_relay = true where shop_id = tests.id('shop');
insert into tests.ids values ('order', tests.place_order());
insert into public.order_transfers (order_id, state, amount_found) values (tests.id('order'), 'mismatch', 90);
select tests.login_as(tests.id('shop_owner'));
select results_eq('select state, amount_found, delivered from public.shop_transfers()', $$ values ('mismatch', 90::numeric, false) $$, 'with why it was not accepted');


-- ------------------------------------------------ a shop pays its month
select tests.login_as(tests.id('shop2_owner'));
select results_eq('select fee_egp from public.shop_fee()', $$ values (null::numeric) $$, 'no amount until an admin sets it');
select throws_ok($$ select public.admin_set_shop_fee(tests.id('shop2'), 1) $$, '42501', 'admin_only', 'the shop does not set it');
select tests.login_as(tests.id('admin'));
select lives_ok($$ select public.admin_set_shop_fee(tests.id('shop2'), 3000, true) $$, 'each shop has its own');
select throws_ok($$ select public.admin_set_shop_fee(tests.id('shop2'), -5) $$, 'P0001', 'invalid_transfer_setting', 'a real amount');
select lives_ok($$ select public.admin_save_shop_transfer_settings('01000000001') $$, 'and the number for shops');
select tests.logout();
update public.subscriptions set ends_on = public.cairo_today() - 1, starts_on = public.cairo_today() - 31 where shop_id = tests.id('shop2');
insert into tests.ids values ('s1', gen_random_uuid());
select tests.login_as(tests.id('shop2_owner'));
select results_eq('select fee_egp, with_relay, pay_number from public.shop_fee()', $$ values (3000::numeric, true, '01000000001') $$, 'the shop sees what it owes');
select lives_ok(format($$ insert into storage.objects (bucket_id, name) values ('order-receipts', 'fee/%s/%s') $$, tests.id('shop2_owner'), tests.id('s1')), 'uploads the screenshot');
select lives_ok($$ select public.shop_send_fee(tests.id('s1')) $$, 'and sends it');
select tests.login_as(tests.id('c1'));
select is_empty($$ select id from public.fee_transfers where shop_id is not null $$, 'no courier sees it');
set local role anon;
select is(public.relay_transfer_result((select key from k), tests.id('s1'), tests.fee_sent('s1'), 'confirmed', 3000), 'confirmed', 'Relay finds the money');
select tests.logout();
select results_eq(format($$ select amount_egp, starts_on, ends_on, method::text, with_relay from public.subscriptions where shop_id = %L order by ends_on desc limit 1 $$, tests.id('shop2')),
  $$ values (3000::numeric, public.cairo_today(), (public.cairo_today() + interval '1 month')::date - 1, 'instapay', true) $$, 'a month from today, with Relay');
select tests.login_as(tests.id('shop2_owner'));
select lives_ok('select * from public.shop_transfers()', 'and with it the transfers page');
select tests.login_as(tests.id('admin'));
select results_eq($$ select name, shop_id is not null, state from public.admin_fee_transfers() where id = tests.id('s1') $$, $$ values ('سوبر ماركت النور', true, 'confirmed') $$, 'the admin sees who paid');
select tests.logout();
update public.orders set status = 'cancelled' where shop_id = tests.id('shop2') and status <> 'delivered';
select tests.login_as(tests.id('admin'));
select lives_ok($$ select public.admin_erase_user(tests.id('shop2_owner')) $$, 'erasing the shop');
select tests.logout();
select is((select count(*)::integer from public.fee_transfers where shop_id = tests.id('shop2')) + (select count(*)::integer from public.shop_fees where shop_id = tests.id('shop2')), 0, 'takes its payments with it');

select * from finish();
rollback;
