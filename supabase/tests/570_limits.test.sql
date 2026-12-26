begin;
select plan(51);
select tests.seed_world();
create function tests.doc(p_name text) returns text language sql stable as $$
  select format('insert into storage.objects (bucket_id, name) values (''courier-docs'', %L)', tests.id('c1') || '/' || p_name) $$;
create function tests.fee(p_owner text) returns text language sql volatile as $$
  select format('insert into storage.objects (bucket_id, name) values (''order-receipts'', %L)', 'fee/' || tests.id(p_owner) || '/' || gen_random_uuid()) $$;
grant execute on all functions in schema tests to public;

-- ------------------------------------------------ a courier's papers
update public.couriers set status = 'pending' where id = tests.id('c1');
select tests.login_as(tests.id('c1'));
select lives_ok(tests.doc('national_id-1.jpg'), 'while waiting, a courier adds their papers');
select throws_ok(tests.doc('deep/er.jpg'), '42501', null, 'straight in their folder');
select results_eq($$ with u as (update storage.objects set created_at = now() where bucket_id = 'courier-docs' returning 1) select count(*)::int from u $$, array[0], 'a photo is not replaced');
select lives_ok(format('select public.set_my_courier_doc(%L, %L)', 'national_id', tests.id('c1') || '/national_id-1.jpg'), 'saved');
select lives_ok(format('select public.set_my_courier_doc(%L, %L)', 'national_id', tests.id('c1') || '/national_id-2.jpg'), 'and changed while they wait');
select tests.logout();
update public.couriers set status = 'approved' where id = tests.id('c1');
select tests.login_as(tests.id('c1'));
select throws_ok(format('select public.set_my_courier_doc(%L, %L)', 'national_id', tests.id('c1') || '/other.jpg'), 'P0001', 'papers_approved', 'what was approved stays');
select lives_ok(tests.doc('license-1.jpg'), 'one that was missing can still come');
select lives_ok(format('select public.set_my_courier_doc(%L, %L)', 'license', tests.id('c1') || '/license-1.jpg'), 'and is saved');
select throws_ok(tests.doc('license-2.jpg'), '42501', null, 'then no more');
select tests.logout();
update public.couriers set status = 'pending' where id = tests.id('c1');
insert into storage.objects (bucket_id, name) select 'courier-docs', tests.id('c1') || '/n' || n from generate_series(1, 17) n;
select tests.login_as(tests.id('c1'));
select lives_ok(tests.doc('twenty.jpg'), 'twenty files');
select throws_ok(tests.doc('more.jpg'), '42501', null, 'and no more');
select tests.logout();
update public.couriers set status = 'suspended' where id = tests.id('c2');
select tests.login_as(tests.id('c2'));
select throws_ok(format('insert into storage.objects (bucket_id, name) values (''courier-docs'', %L)', tests.id('c2') || '/x.jpg'), '42501', null, 'a suspended courier adds none');
select tests.logout();

-- ------------------------------------------------ screenshots of fees
insert into storage.objects (bucket_id, name) select 'order-receipts', 'fee/' || tests.id('cfar') || '/' || gen_random_uuid() from generate_series(1, 9);
select tests.login_as(tests.id('cfar'));
select lives_ok(tests.fee('cfar'), 'ten a day');
select throws_ok(tests.fee('cfar'), '42501', null, 'and no more');
select is((select count(*)::int from storage.objects where name like 'fee/%'), 10, 'one''s own stay readable');
select tests.logout();
update storage.objects set created_at = now() - interval '25 hours' where name like 'fee/%';
select tests.login_as(tests.id('cfar'));
select lives_ok(tests.fee('cfar'), 'the next day again');
select tests.login_as(tests.id('shop_owner'));
select lives_ok(tests.fee('shop_owner'), 'the owner of an active shop');
select tests.logout();
update public.shops set status = 'pending' where id = tests.id('shop2');
select tests.login_as(tests.id('shop2_owner'));
select throws_ok(tests.fee('shop2_owner'), '42501', null, 'not one that waits for the admin');
select throws_ok($$ select public.import_shop_customers('[]') $$, 'P0001', 'shop_not_active', 'nor does it import customers');
select tests.logout();
select is((select file_size_limit from storage.buckets where id = 'order-receipts'), 8388608::bigint, 'a photo is no larger than Relay reads');

-- ------------------------------------------------ the customer book
insert into public.shop_customers (shop_id, phone) select tests.id('shop'), '+2010' || lpad(n::text, 8, '0') from generate_series(1, 19999) n;
select tests.login_as(tests.id('shop_owner'));
select throws_ok($$ select public.import_shop_customers('[{"phone": "+201299999991"}, {"phone": "+201299999992"}]') $$, 'P0001', 'too_many_customers', 'a book has 20,000 customers');
select is(public.import_shop_customers('[{"phone": "+201299999991"}, {"phone": "+201000000001"}]'), 2, 'one more fits');
select throws_ok($$ select public.save_shop_customer(null, '+201299999993', 'x', '') $$, 'P0001', 'too_many_customers', 'by hand too');
select lives_ok($$ select public.request_courier('شارع 1', '+201299999994', 30) $$, 'an order never waits for that');

-- ------------------------------------------------ names and numbers
select throws_ok($$ update public.profiles set full_name = repeat('x', 81) where id = auth.uid() $$, '23514', null, 'a name has 80 characters');
select throws_ok($$ select public.create_order(31.08, 29.97, 'x', '+20100', 'NaN') $$, 'P0001', 'invalid_amount', 'a fee is a number');
select throws_ok($$ select public.create_order(31.08, 29.97, 'x', '+20100', 20, 'NaN') $$, 'P0001', 'invalid_amount', 'and so is a price');
select throws_ok($$ select public.create_order(31.08, 29.97, 'x', '+20100', 20, 1000001) $$, 'P0001', 'invalid_amount', 'of a real order');
select throws_ok($$ select public.create_order(31.08, 29.97, 'x', '+20100', null) $$, 'P0001', 'invalid_amount', 'and is given');
select throws_ok($$ select public.create_order('NaN', 29.97, 'x', '+20100', 20) $$, 'P0001', 'invalid_location', 'a door is somewhere');
select lives_ok($$ select public.create_order(31.08, 29.97, repeat('ش', 3000), '+20100', 0, 1000000, '', repeat('x', 3000)) $$, 'long words are cut');
select is((select max(length(dropoff_address)) || ' ' || max(length(note)) from public.orders), '500 1000', 'to a sensible length');
select tests.logout();
select throws_ok($$ update public.orders set order_value_egp = 'NaN' $$, '23514', null, 'the table refuses it too');

-- ------------------------------------------------ what the shop pays
insert into public.shop_fees (shop_id, amount_egp) values (tests.id('shop'), 3000);
insert into public.fee_transfers (id, shop_id, sent_by, day, amount_egp) values (gen_random_uuid(), tests.id('shop'), tests.id('shop_owner'), public.cairo_today(), 3000);
insert into tests.ids values ('emp', tests.create_user('+201000000021', 'shop'));
insert into public.shop_staff (shop_id, phone, name, user_id) values (tests.id('shop'), '201000000021', 'سارة', tests.id('emp'));
select tests.login_as(tests.id('emp'));
select is((select count(*)::int from public.shop_fees) + (select count(*)::int from public.fee_transfers), 0, 'an employee does not read it');
select tests.login_as(tests.id('shop_owner'));
select is((select count(*)::int from public.shop_fees) + (select count(*)::int from public.fee_transfers), 2, 'the owner does');
select tests.login_as(tests.id('admin'));
select is((select count(*)::int from public.shop_fees) + (select count(*)::int from public.fee_transfers), 2, 'and the admin');
select tests.logout();

-- ------------------------------------------------ the join form
select set_config('request.headers', '{"cf-connecting-ip": "2001:db8:1:2::1"}', true);
select is(public.request_sender(), '2001:db8:1:2::/64', 'a network of IPv6 is one sender');
select set_config('request.headers', '{"cf-connecting-ip": "10.0.0.1"}', true);
select is(public.request_sender(), '10.0.0.1', 'an IPv4 address is itself');
insert into public.signup_attempts (ip) select '2001:db8:1:2::/64' from generate_series(1, 20);
select set_config('request.headers', '{"cf-connecting-ip": "2001:db8:1:2:ffff::9"}', true);
select throws_ok($$ select public.request_signup('shop', 'محل', '+201000000195') $$, 'P0001', 'too_many_signups', 'whichever of its addresses it uses');
insert into public.signup_requests (role, name, phone, created_at) values ('shop', 'قديم', '201000000196', now() - interval '31 days');
select set_config('request.headers', '{"cf-connecting-ip": "10.0.0.1"}', true);
select lives_ok($$ select public.request_signup('shop', 'محل', '+201000000195') $$, 'another sender asks');
select results_eq('select phone from public.signup_requests', $$ values ('201000000195') $$, 'and a request nobody answered in a month is gone');

-- ------------------------------------------------ reports from signed-out phones
create function tests.report(p_ip text, n integer) returns integer language sql as $$
  select set_config('request.headers', json_build_object('cf-connecting-ip', p_ip)::text, true);
  select public.log_events('{"app": "shop"}', (select jsonb_agg('{"level": "warn", "event": "x"}'::jsonb) from generate_series(1, n))) $$;
set local role anon;
select is(tests.report('10.0.0.1', 100) + tests.report('10.0.0.1', 100), 200, 'a sender has two hundred an hour');
select is(tests.report('10.0.0.1', 5), 0, 'and no more');
select is(tests.report('10.0.0.2', 5), 5, 'which leaves the others theirs');
select throws_ok('select * from public.log_senders', '42501', null, 'the counts are closed');
reset role;
select ok(not exists (select 1 from public.log_senders where sender like '%10.0%'), 'and keep no address');

-- ------------------------------------------------ ending a link with Relay
insert into public.admin_accounts (user_id, is_super) values (tests.id('admin'), true) on conflict (user_id) do update set is_super = true;
update public.subscriptions set with_relay = true;
create temp table k (name text primary key, key text);
grant all on k to public;
select tests.login_as(tests.id('shop_owner'));
insert into k values ('shop', public.make_relay_pairing());
select tests.login_as(tests.id('admin'));
insert into k values ('admin', public.make_admin_relay_pairing());
select public.remove_admin_relay_key();
select tests.logout();
set local role anon;
select throws_ok($$ select public.relay_claim_pairing((select key from k where name = 'admin')) $$, 'P0001', 'pairing_expired', 'the admin''s ticket ends with the link');
select isnt_empty($$ select 1 from public.relay_pairing_info((select key from k where name = 'shop')) $$, 'the shop''s is its own');
select tests.login_as(tests.id('shop_owner'));
select public.remove_relay_key();
select tests.logout();
set local role anon;
select throws_ok($$ select public.relay_claim_pairing((select key from k where name = 'shop')) $$, 'P0001', 'pairing_expired', 'and ends the same way');
reset role;

-- ------------------------------------------------ a transfer nobody confirmed
insert into tests.ids values ('open', tests.place_order()), ('refused', tests.place_order());
update public.orders set status = 'accepted', courier_id = tests.id('cfar'), accepted_at = now() where id in (tests.id('open'), tests.id('refused'));
update public.orders set status = 'delivered', delivered_at = now() where id in (tests.id('open'), tests.id('refused'));
insert into public.order_transfers (order_id, state, sent_at) values
  (tests.id('open'), 'no_sms', now() - interval '20 days'), (tests.id('refused'), 'refused', now() - interval '20 days');
select tests.login_as(tests.id('admin'));
select results_eq('select order_id, state from public.admin_shop_transfers()', $$ values (tests.id('open'), 'no_sms') $$, 'stays in the admin''s list until someone does');
select results_eq('select order_id from public.admin_courier_cash()', $$ values (tests.id('refused')) $$, 'and who holds cash is counted as before');
select tests.logout();

select * from finish();
rollback;
