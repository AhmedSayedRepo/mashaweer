begin;
select plan(11);
select tests.seed_world();
create temp table sent (tokens text[], title text, body text);
grant all on sent to public;
create or replace function public.send_push(p_tokens text[], p_title text, p_body text, p_data jsonb) returns void
language plpgsql security definer as $$
begin
  if cardinality(p_tokens) > 0 and p_title = 'لسه في الوردية؟' then insert into pg_temp.sent values (p_tokens, p_title, p_body); end if;
end $$;
insert into public.push_tokens (token, user_id) values ('c1', tests.id('c1'));
update public.couriers set is_available = false;
update public.couriers set is_available = true where id = tests.id('c1');

select is(public.remind_idle_shifts(), 0, 'not at the start of a shift');

update public.shift_marks set started_at = now() - interval '121 minutes';
select is(public.remind_idle_shifts(), 1, 'two hours with no order');
select results_eq('select tokens from sent', $$ values (array['c1']) $$, 'the courier hears it');
select is(public.remind_idle_shifts(), 0, 'not again at once');
update public.shift_marks set reminded_at = now() - interval '121 minutes';
select is(public.remind_idle_shifts(), 1, 'again two hours later');

update public.couriers set is_available = false where id = tests.id('c1');
update public.shift_marks set reminded_at = now() - interval '121 minutes';
select is(public.remind_idle_shifts(), 0, 'nothing after the shift ends');
update public.couriers set is_available = true where id = tests.id('c1');
select is(public.remind_idle_shifts(), 0, 'a new shift counts from its start');

-- An order just accepted is activity, however long the shift.
create temp table o as select tests.place_order('shop_owner') as id;
grant all on o to public;
select tests.login_as(tests.id('c1'));
select public.accept_order((select id from o));
select tests.logout();
update public.shift_marks set started_at = now() - interval '5 hours', reminded_at = null;
select is(public.remind_idle_shifts(), 0, 'a fresh order keeps quiet');

delete from pg_temp.sent;
update public.orders set requested_at = now() - interval '4 hours', accepted_at = now() - interval '3 hours'
 where id = (select id from o);
select is(public.remind_idle_shifts(), 1, 'an order left open is reminded too');
select ok((select body like 'معاك أوردر مفتوح%' from sent), 'and says so');

select ok(not has_function_privilege('authenticated', 'public.remind_idle_shifts()', 'execute'), 'the job is closed to everyone');
select * from finish();
rollback;
