begin;
select plan(4);
select tests.seed_world();

-- What would be sent, instead of the network.
create temp table sent (title text, data jsonb);
grant all on sent to public;
create or replace function public.send_push(p_tokens text[], p_title text, p_body text, p_data jsonb) returns void
language plpgsql security definer as $$
begin
  if cardinality(p_tokens) > 0 then insert into pg_temp.sent values (p_title, p_data); end if;
end $$;
insert into public.push_tokens (token, user_id) values ('c1', tests.id('c1'));

insert into tests.ids values ('o1', tests.place_order());
delete from sent;
select tests.login_as(tests.id('admin'));
select public.admin_assign_order(tests.id('o1'), tests.id('c1'));
select tests.logout();

select is((select data ->> 'event' from sent where title = 'الإدارة ادّتك أوردر'), 'assigned', 'the courier''s push says it is an assignment');
select is((select (data ->> 'accepted')::bigint from sent where title = 'الإدارة ادّتك أوردر'),
          (select floor(extract(epoch from accepted_at))::bigint from public.orders where id = tests.id('o1')),
          'and which one');
select is((select (data ->> 'ttl')::int from sent where title = 'الإدارة ادّتك أوردر'), 600, 'and expires after ten minutes');
select is((select count(*)::int from sent where title <> 'الإدارة ادّتك أوردر' and data ? 'ttl'), 0, 'no other push does');

select * from finish();
rollback;
