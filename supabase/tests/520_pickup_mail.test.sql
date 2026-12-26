begin;
select plan(15);
select tests.seed_world();

create function tests.pick_up(p_name text) returns void language plpgsql as $$
begin
  update public.orders set status = 'accepted', courier_id = tests.id('c1'), accepted_at = now() where id = tests.id(p_name);
  update public.orders set status = 'picked_up', picked_up_at = now() where id = tests.id(p_name);
end $$;
update public.app_settings set value = '1' where key = 'delivery_code_required';

select tests.login_as(tests.id('shop_owner'));
select lives_ok($$ select public.save_shop_customer(null, '+201234567890', 'منى', 'شارع 5', ' Mona@Example.test ') $$, 'a customer with an email');
select is((select email from public.shop_customers where phone = '+201234567890'), 'mona@example.test', 'kept in lower case');
select public.save_shop_customer((select id from public.shop_customers where phone = '+201234567890'), '+201234567890', 'منى', 'شارع 6');
select is((select email from public.shop_customers where phone = '+201234567890'), 'mona@example.test', 'an app that does not send it leaves it');
select throws_ok($$ select public.set_shop_customer_email('+201234567890', 'not an email') $$, 'P0001', 'invalid_email', 'checked');
select throws_ok($$ select public.set_shop_customer_email('+201099999999', 'a@example.test') $$, 'P0002', 'customer_not_found', 'only a customer in the book');
select throws_ok('select * from public.order_mails', '42501', null, 'the queue is closed');
select throws_ok($$ select * from public.claim_order_mail(gen_random_uuid()) $$, '42501', null, 'and nobody reads it from outside');
select tests.login_as(tests.id('shop2_owner'));
select throws_ok($$ select public.set_shop_customer_email('+201234567890', 'thief@example.test') $$, 'P0002', 'customer_not_found', 'another shop does not set it');
select tests.logout();

insert into tests.ids values ('o1', tests.place_order());
select tests.pick_up('o1');
select is((select count(*)::int from public.order_mails where order_id = tests.id('o1')), 1, 'a pickup queues the mail');
select results_eq(
  $$ select email, customer_name, shop_name, courier_name, code, track_token from public.claim_order_mail((select id from public.order_mails where order_id = tests.id('o1'))) $$,
  $$ select 'mona@example.test'::text, 'عم محمد'::text, 'صيدلية الهرم'::text, 'محمود'::text, c.code, o.track_token from public.orders o join public.order_codes c on c.order_id = o.id where o.id = tests.id('o1') $$,
  'with the code and the link');
select is_empty($$ select * from public.claim_order_mail((select id from public.order_mails where order_id = tests.id('o1'))) $$, 'not twice');

update public.orders set status = 'accepted' where id = tests.id('o1');
update public.orders set status = 'picked_up' where id = tests.id('o1');
select is((select count(*)::int from public.order_mails where order_id = tests.id('o1')), 1, 'one mail per order');

select tests.login_as(tests.id('shop_owner'));
select lives_ok($$ select public.set_shop_customer_email('+201234567890', '') $$, 'taken off again');
select tests.logout();
insert into tests.ids values ('o2', tests.place_order());
select tests.pick_up('o2');
select is((select count(*)::int from public.order_mails where order_id = tests.id('o2')), 0, 'no mail without an email');
select is((select status::text from public.orders where id = tests.id('o2')), 'picked_up', 'and the pickup is the same');

select * from finish();
rollback;
