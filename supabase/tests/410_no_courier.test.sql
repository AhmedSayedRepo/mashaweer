begin;
select plan(10);
select tests.seed_world();
create temp table sent (tokens text[], title text);
grant all on sent to public;
create or replace function public.send_push(p_tokens text[], p_title text, p_body text, p_data jsonb) returns void
language plpgsql security definer as $$
begin
  if cardinality(p_tokens) > 0 then insert into pg_temp.sent values (p_tokens, p_title); end if;
end $$;
insert into public.push_tokens (token, user_id) values ('c1', tests.id('c1'));
update public.couriers set is_available = false where id <> tests.id('c1');

-- Yesterday's shift, still open.
delete from public.courier_day_passes;
create temp table o as select tests.place_order() as id;
grant all on o to public;
select results_eq('select tokens, title from sent', $$ values (array['c1'], 'فيه أوردر قريب منك') $$, 'the unpaid courier hears why');
insert into o select tests.place_order();
select is((select count(*) from sent), 1::bigint, 'once a day');
select tests.login_as(tests.id('c1'));
select ok(not public.my_day_pass(), 'their app knows');
select tests.login_as(tests.id('shop_owner'));
select is((select count(*) from public.unserved_orders()), 2::bigint, 'the shop sees that nobody can take them');
select tests.login_as(tests.id('shop2_owner'));
select is_empty('select 1 from public.unserved_orders()', 'another shop sees nothing');
select tests.logout();

truncate sent;
insert into public.courier_day_passes (courier_id, pass_date, amount_egp, method, recorded_by)
values (tests.id('c1'), public.cairo_today(), 50, 'cash', tests.id('admin'));
select is((select array_agg(title) from sent), array['أوردر مستني طيار'], 'paid: they hear about the waiting orders');
select tests.login_as(tests.id('c1'));
select ok(public.my_day_pass(), 'their app knows that too');
select tests.login_as(tests.id('shop_owner'));
select is_empty('select 1 from public.unserved_orders()', 'and the shop is waiting for a real courier');
select tests.logout();
select ok(not has_function_privilege('anon', 'public.unserved_orders()', 'execute'), 'closed to visitors');
select ok(not has_function_privilege('authenticated', 'public.tell_unpaid_couriers()', 'execute'), 'and the trigger to everyone');
select * from finish();
rollback;
