-- A courier who forgets the shift on keeps sending their location, and the phone's battery pays for it.
-- After two hours with nothing happening (no order accepted, picked up, delivered or cancelled) they are
-- reminded, and again every two hours while that goes on. Nothing is ended for them.

-- When the shift last started, and the last reminder in it.
create table public.shift_marks (
  courier_id uuid primary key references public.couriers(id) on delete cascade,
  started_at timestamptz not null default now(),
  reminded_at timestamptz
);
alter table public.shift_marks enable row level security;
revoke all on public.shift_marks from anon, authenticated;

create function public.mark_shift_start() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.shift_marks (courier_id) values (new.id)
  on conflict (courier_id) do update set started_at = now(), reminded_at = null;
  return null;
end $$;
create trigger couriers_mark_shift after update of is_available on public.couriers
  for each row when (new.is_available and not old.is_available) execute function public.mark_shift_start();

-- A shift that is on already counts from now.
insert into public.shift_marks (courier_id) select id from public.couriers where is_available;

-- Every five minutes.
create function public.remind_idle_shifts() returns integer
language plpgsql security definer set search_path = '' as $$
declare v record; n integer := 0;
begin
  for v in
    update public.shift_marks m
       set reminded_at = now()
      from public.couriers c
     where c.id = m.courier_id and c.is_available and c.status = 'approved'
       -- greatest() skips the nulls: no order yet, or no reminder yet.
       and greatest(m.started_at, m.reminded_at,
             (select max(greatest(o.accepted_at, o.picked_up_at, o.delivered_at, o.cancelled_at))
                from public.orders o where o.courier_id = c.id)
           ) <= now() - interval '2 hours'
    returning m.courier_id, exists (select 1 from public.orders o
      where o.courier_id = m.courier_id and o.status in ('accepted', 'picked_up')) as carrying
  loop
    n := n + 1;
    perform public.send_push(public.user_push_tokens(v.courier_id), 'لسه في الوردية؟',
      case when v.carrying
        then 'معاك أوردر مفتوح من ساعتين من غير أي خطوة. لو خلّصته سجّله، واقفل الوردية عشان البطارية.'
        else 'مفيش أوردرات معاك من ساعتين. لو خلصت شغلك، اقفل الوردية عشان البطارية.' end,
      '{}'::jsonb);
  end loop;
  return n;
end $$;

revoke execute on function public.mark_shift_start(), public.remind_idle_shifts() from anon, authenticated, public;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    execute $c$ select cron.schedule('idle-shifts', '*/5 * * * *', 'select public.remind_idle_shifts()') $c$;
  end if;
end $$;
