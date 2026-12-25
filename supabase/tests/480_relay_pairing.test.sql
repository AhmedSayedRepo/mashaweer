begin;
select plan(16);
select tests.seed_world();
insert into public.admin_accounts (user_id, is_super) values (tests.id('admin'), true) on conflict (user_id) do update set is_super = true;
create temp table k (name text primary key, key text);
grant all on k to public;

-- ------------------------------------------------ the shop's ticket
select tests.login_as(tests.id('shop_owner'));
select throws_ok('select public.make_relay_pairing()', 'P0001', 'relay_not_in_plan', 'no ticket without the plan with Relay');
select tests.login_as(tests.id('admin'));
select lives_ok($$ select public.record_subscription_payment(tests.id('shop'), 200, public.cairo_today(), public.cairo_today() + 29, 'cash', true) $$, 'the shop gets it');
select tests.login_as(tests.id('shop_owner'));
insert into k values ('old', public.make_relay_pairing());
insert into k values ('shop', public.make_relay_pairing());
select throws_ok('select * from public.relay_pairings', '42501', null, 'the tickets are not readable');
select throws_ok($$ select public.relay_claim_pairing((select key from k where name = 'shop')) $$, '42501', null, 'the app cannot take the key');

-- ------------------------------------------------ Relay, with no account
select tests.logout();
set local role anon;
select throws_ok($$ select * from public.relay_pairing_info((select key from k where name = 'old')) $$, 'P0001', 'pairing_expired', 'a new ticket ends the one before');
select results_eq($$ select admin, shop_name is not null from public.relay_pairing_info((select key from k where name = 'shop')) $$, $$ values (false, true) $$, 'Relay shows whose ticket it is');
insert into k values ('key', public.relay_claim_pairing((select key from k where name = 'shop')));
select matches((select key from k where name = 'key'), '^[0-9a-f]{64}$', 'and trades it for a key');
select lives_ok($$ select * from public.relay_transfers((select key from k where name = 'key')) $$, 'that works');
select throws_ok($$ select public.relay_claim_pairing((select key from k where name = 'shop')) $$, 'P0001', 'pairing_expired', 'once only');
select tests.login_as(tests.id('shop_owner'));
select isnt_empty('select 1 from public.relay_link() where seen_at is not null', 'the shop sees it linked');

-- ------------------------------------------------ the admin's
select throws_ok('select public.make_admin_relay_pairing()', '42501', 'super_admin_only', 'a shop makes no admin ticket');
select tests.login_as(tests.id('admin'));
insert into k values ('admin', public.make_admin_relay_pairing());
select tests.logout();
update public.relay_pairings set expires_at = now() - interval '1 second' where shop_id is null;
select tests.logout();
set local role anon;
select throws_ok($$ select public.relay_claim_pairing((select key from k where name = 'admin')) $$, 'P0001', 'pairing_expired', 'ten minutes, no more');
select tests.login_as(tests.id('admin'));
update k set key = public.make_admin_relay_pairing() where name = 'admin';
select tests.logout();
set local role anon;
select results_eq($$ select admin, shop_name from public.relay_pairing_info((select key from k where name = 'admin')) $$, $$ values (true, null::text) $$, 'the admin''s ticket says so');
update k set key = public.relay_claim_pairing(key) where name = 'admin';
select lives_ok($$ select * from public.relay_transfers((select key from k where name = 'admin')) $$, 'the admin''s key works');
select tests.login_as(tests.id('admin'));
select isnt_empty('select 1 from public.admin_relay_link() where seen_at is not null', 'and the admin app sees it linked');
select tests.login_as(tests.id('shop_owner'));
select isnt_empty('select 1 from public.relay_link()', 'the shop''s link stays');

select * from finish();
rollback;
