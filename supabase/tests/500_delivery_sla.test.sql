begin;
select plan(14);
select tests.seed_world();

-- What would be sent, instead of the network.
create temp table sent (tokens text[], title text, body text, data jsonb);
grant all on sent to public;
create or replace function public.send_push(p_tokens text[], p_title text, p_body text, p_data jsonb) returns void
language plpgsql security definer as $$
begin
  if cardinality(p_tokens) > 0 then insert into pg_temp.sent values (p_tokens, p_title, p_body, p_data); end if;
end $$;
insert into public.push_tokens (token, user_id) values ('owner', tests.id('shop_owner')), ('admin', tests.id('admin'));

-- ------------------------------------------------ who sets it
select is((select sla_minutes from public.shops where id = tests.id('shop')), null, 'a shop starts with the standard time');
select tests.login_as(tests.id('shop_owner'));
select throws_ok(format('select public.admin_set_shop_sla(%L, 30)', tests.id('shop')), '42501', null, 'a shop cannot set its own time');
select throws_ok('select public.admin_save_delivery_sla(30)', '42501', null, 'nor the standard one');
select tests.logout();
select tests.login_as(tests.id('admin'));
select throws_ok(format('select public.admin_set_shop_sla(%L, 4)', tests.id('shop')), 'P0001', 'invalid_sla', 'not under five minutes');
select throws_ok('select public.admin_save_delivery_sla(241)', 'P0001', 'invalid_sla', 'nor over four hours');
select lives_ok('select public.admin_save_delivery_sla(45)', 'the admin sets the standard time');
select lives_ok(format('select public.admin_set_shop_sla(%L, 20)', tests.id('shop')), 'and one shop''s own');
select tests.logout();
select tests.login_as(tests.id('shop_owner'));
select is((select sla_minutes from public.my_shop()), 20, 'the shop reads it');
select tests.logout();

-- ------------------------------------------------ past the time
create temp table o (name text primary key, id uuid);
grant all on o to public;
insert into o select 'a', tests.place_order();
truncate sent;
update public.orders set requested_at = now() - interval '9 minutes' where id = (select id from o where name = 'a');
select is(public.alert_late_orders(), 0, 'inside the time nothing is sent');
-- Accepted nine minutes ago, so no step is late: only the shop's time is over.
update public.orders set status = 'accepted', courier_id = tests.id('c1'), accepted_at = now() - interval '9 minutes',
  requested_at = now() - interval '21 minutes' where id = (select id from o where name = 'a');
-- Accepting itself told the shop; only what the job sends is looked at.
truncate sent;
select is(public.alert_late_orders(), 1, 'the shop''s own 20 minutes are over');
select results_eq('select tokens::text, title, body from sent order by 1',
  $$ values ('{admin}', 'أوردر عدّى المهلة · صيدلية الهرم', 'عدّى مهلة الـ 20 دقيقة ولسه ما اتسلّمش.'),
            ('{owner}', 'أوردر عدّى المهلة', 'عدّى مهلة الـ 20 دقيقة ولسه ما اتسلّمش.') $$, 'the shop and the admin hear');
update public.orders set status = 'picked_up', picked_up_at = now() where id = (select id from o where name = 'a');
select is(public.alert_late_orders(), 0, 'once for the order, not for each step');
select tests.login_as(tests.id('admin'));
select lives_ok(format('select public.admin_set_shop_sla(%L, null)', tests.id('shop')), 'back to the standard time');
select tests.logout();
select is((select sla_minutes from public.shops where id = tests.id('shop')), null, 'which is kept as no time of its own');

select * from finish();
rollback;
