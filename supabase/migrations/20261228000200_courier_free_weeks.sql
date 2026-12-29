-- The launch campaign, switched on by the super admin from the settings. While it is on, a courier
-- approved pays no shift fee for their first two weeks, counted from the day of the approval (that day
-- and the 13 after it, Cairo days). Couriers approved while it is off, before the launch or after it
-- was stopped, get none. Stopping it makes everyone pay again; starting it again gives back what is
-- left of each courier's two weeks. The admin's weekly numbers for the campaign come with it.

insert into public.app_settings (key, value) values ('courier_free_days', '14'), ('launch_campaign', 'false')
on conflict (key) do nothing;

-- The last day without a shift fee. Null: not approved yet. A past day: approved with no free weeks.
alter table public.couriers add column free_until date;
-- Already approved (or suspended since): not new, so no free days.
update public.couriers set free_until = public.cairo_today() - 1 where status <> 'pending';

-- Set once, at the first approval. Suspending and approving again doesn't start them over.
create function public.give_free_days() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_days integer := public.setting_int('courier_free_days');
begin
  if tg_op = 'INSERT' then
    new.free_until := null;
  elsif old.status = 'approved' then
    return new;
  end if;
  if new.status = 'approved' and new.free_until is null then
    -- Outside the campaign the day before is written, so that a later approval doesn't give them any.
    new.free_until := public.cairo_today()
      + case when public.setting_text('launch_campaign') = 'true' and v_days > 0 then v_days - 1 else -1 end;
  end if;
  return new;
end $$;
create trigger couriers_free_days before insert or update of status on public.couriers
  for each row execute function public.give_free_days();

-- Today's fee is paid, or none is owed. Everything that asks "may this courier work today" asks here.
create or replace function public.courier_has_day_pass(p_courier uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.courier_day_passes
    where courier_id = p_courier and pass_date = public.cairo_today()
  ) or exists (
    select 1 from public.couriers
    where id = p_courier and free_until >= public.cairo_today()
      and public.setting_text('launch_campaign') = 'true'
  )
$$;

-- Starts and stops the campaign. It decides what couriers pay, so it is the super admin's.
create function public.admin_set_launch_campaign(p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_super_admin() then raise exception 'super_admin_only' using errcode = '42501'; end if;
  if p_on is null then raise exception 'invalid_launch_campaign' using errcode = 'P0001'; end if;
  update public.app_settings set value = to_jsonb(p_on), updated_at = now()
   where key = 'launch_campaign' and value is distinct from to_jsonb(p_on);
end $$;

-- ------------------------------------------------------- shift days
-- The days each courier started a shift. Only the last start was kept before, so this counts from the
-- first full day after this update.
create table public.courier_shift_days (
  courier_id uuid not null references public.couriers (id) on delete cascade,
  day date not null,
  primary key (courier_id, day)
);
alter table public.courier_shift_days enable row level security;
revoke all on public.courier_shift_days from anon, authenticated;

insert into public.app_settings (key, value) values ('shift_days_since', to_jsonb((public.cairo_today() + 1)::text))
on conflict (key) do nothing;

create function public.note_shift_day() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.courier_shift_days (courier_id, day) values (new.id, public.cairo_today()) on conflict do nothing;
  return null;
end $$;
create trigger couriers_note_shift_day after update of is_available on public.couriers
  for each row when (new.is_available and not old.is_available) execute function public.note_shift_day();
insert into public.courier_shift_days (courier_id, day) select id, public.cairo_today() from public.couriers where is_available;

-- ----------------------------------------------------- weekly numbers
-- Weeks start on Saturday. Newest first; the first one is the week in progress.
create function public.admin_weekly_numbers(p_weeks integer default 4) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_today date := public.cairo_today();
  -- dow: Sunday is 0, Saturday 6.
  v_start date := v_today - ((extract(dow from v_today)::integer + 1) % 7);
  v_first date;
  v_since date := public.setting_text('shift_days_since')::date;
  v jsonb;
begin
  if not public.is_admin() then raise exception 'admin_only' using errcode = '42501'; end if;
  if (p_weeks between 1 and 12) is not true then raise exception 'invalid_range' using errcode = 'P0001'; end if;
  v_first := v_start - 7 * (p_weeks - 1);

  with w as (
    select f as first_day, f + 6 as last_day,
           -- The days that are over; on a week's first day, that day.
           greatest(f, least(f + 6, v_today - 1)) as closed_day
      from (select v_first + 7 * n as f from generate_series(0, p_weeks - 1) n) x
  ),
  o as (
    select id, shop_id, courier_id, status, requested_at, accepted_at,
           (requested_at at time zone 'Africa/Cairo')::date as day,
           (accepted_at at time zone 'Africa/Cairo')::date as accepted_day
      from public.orders
     where requested_at >= (v_first - 1)::timestamp at time zone 'Africa/Cairo'
  ),
  worked as (
    select courier_id, day from public.courier_shift_days where day >= v_first
    union
    select courier_id, accepted_day from o where courier_id is not null and accepted_day >= v_first
  ),
  delivered as (
    select courier_id, (delivered_at at time zone 'Africa/Cairo')::date as day
      from public.orders where status = 'delivered' and courier_id is not null
  ),
  starts as (
    select courier_id, min(day) as first_day from delivered group by courier_id
  ),
  trials as (
    -- A trial shop: its first subscription was recorded at zero.
    select shop_id, (created_at at time zone 'Africa/Cairo')::date as day
      from (select distinct on (shop_id) shop_id, amount_egp, created_at
              from public.subscriptions order by shop_id, created_at, amount_egp) first
     where amount_egp = 0
  ),
  paid as (
    select shop_id, min((created_at at time zone 'Africa/Cairo')::date) as day
      from public.subscriptions where amount_egp > 0 group by shop_id
  )
  select jsonb_build_object(
    'shifts_since', v_since,
    'weeks', jsonb_agg(jsonb_build_object(
      'from', w.first_day,
      'to', w.last_day,
      'counted_to', w.closed_day,
      'shops_ordered', (select count(distinct shop_id) from o where day between w.first_day and w.last_day),
      'shops_every_day', (select count(*) from (
          select shop_id from o where day between w.first_day and w.closed_day
           group by shop_id having count(distinct day) = w.closed_day - w.first_day + 1) x),
      -- Null shift_days: the week is older than the record of shifts.
      'shift_days', case when v_since <= w.last_day then
          (select count(*) from worked where day between greatest(w.first_day, v_since) and w.last_day) end,
      'shift_delivered', case when v_since <= w.last_day then
          (select count(*) from o where status = 'delivered'
             and accepted_day between greatest(w.first_day, v_since) and w.last_day) end,
      'avg_accept_min', (select round((avg(extract(epoch from accepted_at - requested_at)) / 60)::numeric, 1)
          from o where day between w.first_day and w.last_day and accepted_at is not null),
      'cancelled_unaccepted', (select count(*) from o
          where day between w.first_day and w.last_day and status = 'cancelled' and accepted_at is null),
      'trial_shops', (select count(*) from trials t where t.day <= w.last_day),
      'trial_paid', (select count(*) from trials t join paid p using (shop_id)
          where t.day <= w.last_day and p.day <= w.last_day),
      -- Couriers whose second week (days 8 to 14 from their first delivery) is over, and who
      -- delivered in it.
      'second_week_couriers', (select count(*) from starts s
          where s.first_day + 13 <= least(w.last_day, v_today - 1)),
      'second_week_stayed', (select count(*) from starts s
          where s.first_day + 13 <= least(w.last_day, v_today - 1)
            and exists (select 1 from delivered d where d.courier_id = s.courier_id
                          and d.day between s.first_day + 7 and s.first_day + 13))
    ) order by w.first_day desc)
  ) into v
  from w;
  return v;
end $$;

revoke execute on function public.give_free_days(), public.note_shift_day() from anon, authenticated, public;
revoke execute on function public.admin_weekly_numbers(integer), public.admin_set_launch_campaign(boolean) from anon, public;
grant execute on function public.admin_weekly_numbers(integer), public.admin_set_launch_campaign(boolean) to authenticated;
