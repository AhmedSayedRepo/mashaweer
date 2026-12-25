begin;
select plan(2);
select tests.seed_world();

-- What would be sent, instead of the network.
create temp table sent (title text, body text);
grant all on sent to public;
create or replace function public.send_push(p_tokens text[], p_title text, p_body text, p_data jsonb) returns void
language plpgsql security definer as $$
begin
  if cardinality(p_tokens) > 0 then insert into pg_temp.sent values (p_title, p_body); end if;
end $$;
insert into public.push_tokens (token, user_id) values ('c1', tests.id('c1'));

select tests.place_order();
select is((select title from sent), 'أوردر جديد · 25 جنيه', 'the pay is in the title, without empty decimals');
select is((select body from sent), 'من صيدلية الهرم', 'and the shop is below');

select * from finish();
rollback;
