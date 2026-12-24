-- A courier who starts the day without paying hears nothing afterwards: the app refuses to start the
-- shift, and a shift left open overnight just stays quiet. Ten minutes later they are reminded.

-- When a courier was first seen wanting to work today without today's fees.
create table public.unpaid_starts (
  courier_id uuid not null references public.couriers(id) on delete cascade,
  day date not null,
  noted_at timestamptz not null default now(),
  reminded_at timestamptz,
  primary key (courier_id, day)
);
alter table public.unpaid_starts enable row level security;
revoke all on public.unpaid_starts from anon, authenticated;

-- The courier's app calls this when "start shift" is refused for the fees, or when it opens on a shift
-- that has none. The first time of the day counts.
create function public.note_unpaid_start() returns void
language sql security definer set search_path = '' as $$
  insert into public.unpaid_starts (courier_id, day)
  select c.id, public.cairo_today() from public.couriers c
   where c.id = auth.uid() and c.status = 'approved' and not public.courier_has_day_pass(c.id)
  on conflict do nothing
$$;

-- Every minute. Once a day, and only if the fees are still not recorded.
create function public.remind_unpaid_starts() returns integer
language plpgsql security definer set search_path = '' as $$
declare v uuid; n integer := 0;
begin
  delete from public.unpaid_starts where day < public.cairo_today();
  for v in
    update public.unpaid_starts u
       set reminded_at = now()
      from public.couriers c
     where c.id = u.courier_id and c.status = 'approved'
       and u.day = public.cairo_today() and u.reminded_at is null
       and u.noted_at <= now() - interval '10 minutes'
       and not public.courier_has_day_pass(c.id)
    returning u.courier_id
  loop
    n := n + 1;
    perform public.send_push(public.user_push_tokens(v), 'إنت ما دفعتش وردية النهاردة',
      'ادفع رسوم النهارده للإدارة عشان توصلك الأوردرات.', '{}'::jsonb);
  end loop;
  return n;
end $$;

-- Ending the shift before the reminder went out means they are not working: nothing to remind.
create function public.drop_unpaid_start() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.unpaid_starts where courier_id = new.id and reminded_at is null;
  return null;
end $$;
create trigger couriers_drop_unpaid after update of is_available on public.couriers
  for each row when (old.is_available and not new.is_available) execute function public.drop_unpaid_start();

revoke execute on function public.remind_unpaid_starts(), public.drop_unpaid_start() from anon, authenticated, public;
revoke execute on function public.note_unpaid_start() from anon, public;
grant execute on function public.note_unpaid_start() to authenticated;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    execute $c$ select cron.schedule('unpaid-starts', '* * * * *', 'select public.remind_unpaid_starts()') $c$;
  end if;
end $$;
