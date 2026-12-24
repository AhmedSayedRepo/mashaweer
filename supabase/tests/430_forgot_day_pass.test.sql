begin;
select plan(13);
select tests.seed_world();
create temp table sent (tokens text[], title text);
grant all on sent to public;
create or replace function public.send_push(p_tokens text[], p_title text, p_body text, p_data jsonb) returns void
language plpgsql security definer as $$
begin
  if cardinality(p_tokens) > 0 then insert into pg_temp.sent values (p_tokens, p_title); end if;
end $$;
insert into public.push_tokens (token, user_id) values ('c1', tests.id('c1'));
delete from public.courier_day_passes;
update public.couriers set is_available = false;

select tests.login_as(tests.id('c1'));
select throws_ok('select public.set_courier_availability(true)', 'P0001', 'day_pass_required', 'the shift does not start unpaid');
select lives_ok('select public.note_unpaid_start()', 'the app says they tried');
select tests.logout();
select is(public.remind_unpaid_starts(), 0, 'not at once');

update public.unpaid_starts set noted_at = now() - interval '11 minutes';
select is(public.remind_unpaid_starts(), 1, 'ten minutes later');
select results_eq('select tokens, title from sent', $$ values (array['c1'], 'إنت ما دفعتش وردية النهاردة') $$, 'the courier hears it');
select tests.login_as(tests.id('c1'));
select public.note_unpaid_start();
select tests.logout();
update public.unpaid_starts set noted_at = now() - interval '11 minutes';
select is(public.remind_unpaid_starts(), 0, 'once a day');

-- Paid inside the ten minutes: nothing.
delete from public.unpaid_starts;
select tests.login_as(tests.id('c1'));
select public.note_unpaid_start();
select tests.logout();
update public.unpaid_starts set noted_at = now() - interval '11 minutes';
insert into public.courier_day_passes (courier_id, pass_date, amount_egp, method, recorded_by)
values (tests.id('c1'), public.cairo_today(), 50, 'cash', tests.id('admin'));
select is(public.remind_unpaid_starts(), 0, 'paid meanwhile');
select tests.login_as(tests.id('c1'));
delete from pg_temp.sent;
select public.note_unpaid_start();
select tests.logout();
select is((select count(*) from public.unpaid_starts where reminded_at is null and day = public.cairo_today()), 1::bigint,
  'the earlier note stays, nothing new for a paid courier');

-- A shift left open, then ended before the ten minutes are over.
delete from public.courier_day_passes;
update public.couriers set is_available = true where id = tests.id('c1');
update public.couriers set is_available = false where id = tests.id('c1');
select is_empty('select 1 from public.unpaid_starts', 'ending the shift drops the reminder');

-- Yesterday's note is cleared, not sent.
insert into public.unpaid_starts (courier_id, day, noted_at) values (tests.id('c1'), public.cairo_today() - 1, now() - interval '1 day');
select is(public.remind_unpaid_starts(), 0, 'yesterday is over');
select is_empty('select 1 from public.unpaid_starts', 'and cleared');

select ok(not has_function_privilege('anon', 'public.note_unpaid_start()', 'execute'), 'closed to visitors');
select ok(not has_function_privilege('authenticated', 'public.remind_unpaid_starts()', 'execute'), 'and the job to everyone');
select * from finish();
rollback;
