begin;
select plan(36);
select tests.seed_world();
-- One courier carries all the orders here: what is counted is the mail, not the trip.
alter table public.orders disable trigger orders_trip_rules;
create temp table sent (tokens text[], title text, body text);
grant all on sent to public;
create or replace function public.send_push(p_tokens text[], p_title text, p_body text, p_data jsonb) returns void
language plpgsql security definer as $$
begin
  if cardinality(p_tokens) > 0 then insert into pg_temp.sent values (p_tokens, p_title, p_body); end if;
end $$;
insert into public.admin_accounts (user_id, is_super) values (tests.id('admin'), true) on conflict (user_id) do update set is_super = true;
insert into auth.users (email) values ('second@example.test');
insert into tests.ids select 'second', id from auth.users where email = 'second@example.test';
update public.profiles set role = 'admin', full_name = 'التاني' where id = tests.id('second');

-- ------------------------------------------------ names
select is(public.mail_name(E'  منى \u00a0\n  علي '), 'منى علي', 'one line, single spaces');
select is(public.mail_name(repeat('ا', 60)), repeat('ا', 40), 'forty characters');
select is(public.mail_name('د. أحمد'), 'د. أحمد', 'a title with a point stays');
select is(public.mail_name('د.أحمد'), 'د.أحمد', 'with no space too');
select is(string_agg(public.mail_name(n), ''), '', 'nothing that reads like a link or an address')
  from unnest(array['ادخل https://x', 'example.com', 'موقع.مصر', 'www example', 'a@b', 'x/y', 'e' || U&'\200B' || 'xample.com', U&'example\FF0Ecom']) n;
select is(public.mail_name(null), '', 'or no name');

-- ------------------------------------------------ who saw a code
select tests.login_as(tests.id('admin'));
select public.admin_add_account('courier', '+201000000070', 'سيد', tests.id('zone'));
select tests.logout();
select public.send_login_code('{"user": {"phone": "201000000011"}, "sms": {"otp": "333333"}}');
select public.send_login_code('{"user": {"phone": "201000000070"}, "sms": {"otp": "444444"}}');
select tests.login_as(tests.id('admin'));
select is((select count(*)::int from public.admin_login_codes()), 2, 'the admin sees two codes');
select is((select count(*)::int from public.admin_login_codes()), 2, 'and looks again');
select results_eq($$ select target_name, details #>> '{number,1}' from public.admin_action_log(10) where action = 'login_codes.view' order by 2 $$,
  $$ values ('محمود', '011'), ('سيد', '070') $$, 'the log has each once: whose, and the end of the number');
select ok(not exists (select 1 from public.admin_actions where details::text like '%333333%' or details::text like '%1000000011%'), 'never the code or the number');
select tests.login_as(tests.id('second'));
select public.admin_login_codes();
select is((select count(*)::int from public.admin_actions where action = 'login_codes.view' and actor_id = tests.id('second')), 2, 'another admin is written for themself');
select tests.logout();
select public.send_login_code('{"user": {"phone": "201000000011"}, "sms": {"otp": "555555"}}');
update public.login_codes set created_at = now() + interval '1 second' where phone = '201000000011';
select tests.login_as(tests.id('admin'));
select public.admin_login_codes();
select is((select count(*)::int from public.admin_actions where action = 'login_codes.view' and actor_id = tests.id('admin')), 3, 'a new code is seen anew');
select tests.logout();

-- ------------------------------------------------ whose email
insert into public.push_tokens (token, user_id) values ('owner', tests.id('shop_owner')), ('owner2', tests.id('shop2_owner'));
select tests.login_as(tests.id('second'));
select public.admin_set_login_email('201000000002', 'one@example.test');
select public.admin_set_login_email('201000000070', 'invite@example.test');
select tests.login_as(tests.id('admin'));
select public.admin_set_login_email('201000000003', 'two@example.test');
select public.admin_set_login_email('201000000003', 'two@example.test');
select tests.logout();
select results_eq('select tokens, title from sent order by 1', $$ values (array['owner'], 'إيميل كود الدخول اتغيّر'), (array['owner2'], 'إيميل كود الدخول اتغيّر') $$, 'the account hears that its email changed, once');
select ok((select bool_and(body not like '%@%') from sent), 'without the address');
select tests.login_as(tests.id('admin'));
select is((select target_name from public.admin_action_log(20) where action = 'login_emails.update' and target_name = 'سيد'), 'سيد', 'the log says whose, also before they signed in');
select lives_ok(format('select public.admin_remove(%L)', tests.id('second')), 'an admin is removed');
select results_eq($$ select public.admin_login_email('201000000002'), public.admin_login_email('201000000070'), public.admin_login_email('201000000003') $$,
  $$ values (null::text, null::text, 'two@example.test') $$, 'and the emails they set with them');
select tests.logout();
truncate sent;
select tests.login_as(tests.id('admin'));
select public.admin_set_login_email('201000000003', '');
select tests.logout();
select results_eq('select tokens, title from sent', $$ values (array['owner2'], 'إيميل كود الدخول اتشال') $$, 'taking one off is told as well');

-- ------------------------------------------------ the name in a code's mail
select tests.login_as(tests.id('admin'));
select public.admin_set_login_email('201000000070', 'new@example.test', true);
select tests.logout();
insert into tests.ids values ('sayed', tests.create_user('201000000070', 'courier'));
update public.profiles set full_name = 'ادخل على evil.example' where id = tests.id('sayed');
select is((select name from public.claim_account_mail((select id from public.account_mails where phone = '201000000070'))), '', 'a name that is a link is left out');
insert into public.account_mails (kind, phone) values ('code', '201000000070');
update public.profiles set full_name = 'سيد' where id = tests.id('sayed');
select is((select name from public.claim_account_mail((select id from public.account_mails where phone = '201000000070' and claimed_at is null))), 'سيد', 'a real one stays');

-- ------------------------------------------------ many codes asked for on one number
delete from public.account_mails where phone = '201000000070';
select public.queue_account_mail('code', '201000000070') from generate_series(1, 8);
select is((select count(*)::int from public.account_mails where phone = '201000000070'), 5, 'five at once');
update public.account_mails set created_at = now() - interval '11 minutes' where phone = '201000000070';
select public.queue_account_mail('code', '201000000070') from generate_series(1, 3);
select is((select count(*)::int from public.account_mails where phone = '201000000070'), 6, 'then one every ten minutes');

-- ------------------------------------------------ the mail to a customer
create function tests.pick_up(p_order uuid) returns void language plpgsql security definer as $$
begin
  update public.orders set status = 'accepted', courier_id = tests.id('c1'), accepted_at = now() where id = p_order;
  update public.orders set status = 'picked_up', picked_up_at = now() where id = p_order;
end $$;
create function tests.mail_of(p_order uuid) returns uuid language sql stable security definer as $$ select id from public.order_mails where order_id = p_order $$;
select tests.login_as(tests.id('shop_owner'));
select public.save_shop_customer(null, '+201234567890', 'منى', 'شارع 5', 'mona@example.test');
select tests.logout();
insert into tests.ids values ('o1', tests.place_order());
update public.order_contacts set customer_name = 'ادفع هنا https://evil.example' where order_id = tests.id('o1');
update public.profiles set full_name = E'كلّم\u00a0evil.example' where id = tests.id('c1');
update public.shops set name = 'evil.example' where id = tests.id('shop');
select tests.pick_up(tests.id('o1'));
select results_eq(format('select customer_name, shop_name, courier_name from public.claim_order_mail(%L)', tests.mail_of(tests.id('o1'))),
  $$ values ('منى'::text, 'المحل'::text, ''::text) $$, 'names that are links are left out');
update public.shops set name = 'صيدلية الهرم' where id = tests.id('shop');
update public.profiles set full_name = 'محمود' where id = tests.id('c1');

-- An address that changed after it was counted gets nothing.
insert into tests.ids values ('o2', tests.place_order());
select tests.pick_up(tests.id('o2'));
select tests.login_as(tests.id('shop_owner'));
select public.set_shop_customer_email('+201234567890', 'other@example.test');
select tests.logout();
select is_empty(format('select * from public.claim_order_mail(%L)', tests.mail_of(tests.id('o2'))), 'only to the address that was counted');

-- Limits of a day: 10 to an address, however it is written, 100 from a shop, 400 in all.
create function tests.counted() returns integer language plpgsql as $$
declare v_order uuid := tests.place_order(); begin perform tests.pick_up(v_order); return (select count(*) from public.order_mails where order_id = v_order); end $$;
select is(public.mailbox_hash('Mona+shop@example.test'), public.mailbox_hash('mona@example.test'), 'one mailbox');
insert into tests.ids select 'm' || n, tests.place_order() from generate_series(1, 9) n;
insert into public.order_mails (order_id, mailbox) select id, public.mailbox_hash('other@example.test') from tests.ids where name ~ '^m[0-9]$';
select is(tests.counted(), 1, 'the tenth to an address goes');
select is(tests.counted(), 0, 'the next does not');
update public.order_mails set mailbox = 'x' || order_id;
select is(tests.counted(), 1, 'another address has its own');
create function tests.fill(p_owner text, p_to integer) returns void language plpgsql as $$
declare v_shop uuid := (select id from public.shops where owner_id = tests.id(p_owner)); v_zone uuid := tests.id('zone');
begin
  -- Orders that are over, only to count.
  with made as (
    insert into public.orders (shop_id, zone_id, dropoff_location, dropoff_address, delivery_fee_egp, status)
    select v_shop, v_zone, 'SRID=4326;POINT(31 30)', 'x', 1, 'cancelled'
      from generate_series(1, p_to - (select count(*)::int from public.order_mails m join public.orders o on o.id = m.order_id where o.shop_id = v_shop))
    returning id)
  insert into public.order_mails (order_id, mailbox) select id, 'y' || id from made;
end $$;
select tests.fill('shop_owner', 99);
select is(tests.counted(), 1, 'the hundredth of a shop goes');
select is(tests.counted(), 0, 'and no more that day');
update public.order_mails set created_at = now() - interval '25 hours';
select tests.fill('shop2_owner', 400);
select is(tests.counted(), 0, 'four hundred in all');
update public.order_mails set created_at = now() - interval '25 hours'
 where order_id = (select m.order_id from public.order_mails m join public.orders o on o.id = m.order_id where o.shop_id = tests.id('shop2') limit 1);
select is(tests.counted(), 1, 'and again when one is a day old');
select is((select count(*)::int from public.orders where courier_id = tests.id('c1') and status <> 'picked_up'), 0, 'and a pickup never waits for a mail');

-- ------------------------------------------------ an employee who leaves
insert into tests.ids values ('emp', tests.create_user('+201000000021', 'shop'));
select tests.login_as(tests.id('shop_owner'));
select public.add_shop_staff('+201000000021', 'سارة');
select public.save_shop_customer(null, '+201111111111', 'علي', '', 'ali@example.test');
select tests.login_as(tests.id('emp'));
select public.accept_shop_invite((select id from public.my_shop_invites()));
select public.save_shop_customer(null, '+201111111112', 'هدى', '', 'emp@example.test');
select public.save_shop_customer((select id from public.shop_customers where phone = '+201111111111'), '+201111111111', 'علي حسن', '', 'ali@example.test');
select tests.logout();
select results_eq($$ select phone, email_set_by from public.shop_customers where phone like '+20111%' order by 1 $$,
  $$ values ('+201111111111', tests.id('shop_owner')), ('+201111111112', tests.id('emp')) $$, 'who wrote each email is kept, and saving the same one changes nothing');
select tests.login_as(tests.id('shop_owner'));
select public.remove_shop_staff((select id from public.shop_staff));
select results_eq($$ select phone, email from public.shop_customers where phone like '+20111%' order by 1 $$,
  $$ values ('+201111111111', 'ali@example.test'), ('+201111111112', '') $$, 'theirs go with them, the owner''s stay');
select tests.logout();

select ok(not has_function_privilege('authenticated', 'public.waiting_login_codes()', 'execute')
  and not has_function_privilege('anon', 'public.waiting_login_codes()', 'execute'), 'the codes are read in one way only');

select * from finish();
rollback;
