-- What runs by itself, with nothing to pay for: an order is offered to the nearest free courier first,
-- a late order is reported to the shop and the admins, and the shop's owner gets a summary of the day
-- and a reminder before the subscription ends. All of it is pg_cron and the apps' own notifications.

-- ------------------------------------------------------ settings
insert into public.app_settings (key, value) values
  ('auto_dispatch', '1'),        -- 0: every near courier hears about an order at once, as before
  ('offer_seconds', '45'),       -- how long one courier has the order alone
  ('late_accept_min', '10'),     -- nobody accepted
  ('late_pickup_min', '30'),     -- accepted, not picked up
  ('late_delivery_min', '60'),   -- picked up, not delivered
  ('day_summary', '1')
on conflict (key) do nothing;

create function public.admin_save_automations(
  p_auto_dispatch boolean, p_offer_seconds integer,
  p_late_accept_min integer, p_late_pickup_min integer, p_late_delivery_min integer, p_day_summary boolean
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admin_only' using errcode = '42501'; end if;
  -- Three couriers in a row must fit before the order goes further than the first circle.
  if (p_offer_seconds between 20 and 60 and p_late_accept_min between 5 and 240
      and p_late_pickup_min between 5 and 240 and p_late_delivery_min between 5 and 240
      and p_auto_dispatch is not null and p_day_summary is not null) is not true then
    raise exception 'invalid_automation' using errcode = 'P0001';
  end if;
  update public.app_settings a set value = v.value, updated_at = now()
    from (values ('auto_dispatch', to_jsonb(p_auto_dispatch::integer)), ('offer_seconds', to_jsonb(p_offer_seconds)),
                 ('late_accept_min', to_jsonb(p_late_accept_min)), ('late_pickup_min', to_jsonb(p_late_pickup_min)),
                 ('late_delivery_min', to_jsonb(p_late_delivery_min)),
                 ('day_summary', to_jsonb(p_day_summary::integer))) v (key, value)
   where a.key = v.key and a.value is distinct from v.value;
end $$;

-- ------------------------------------------------------ the nearest free courier first
-- An order is offered to one courier at a time, up to three. Accepting stays theirs to press. When the
-- time of an offer is over the order is open again even if the job below stops, because every check
-- compares the time. No near free courier with a fresh position: it goes to everybody at once.
-- offered_to has no foreign key: with a second one from orders to couriers, the API no longer knows which
-- of the two orders(couriers(..)) means, and the installed apps ask for exactly that.
alter table public.orders
  add column offered_to uuid,
  add column offered_until timestamptz,
  add column offer_tried uuid[] not null default '{}';
grant select (offered_to, offered_until, offer_tried) on public.orders to authenticated;
create index orders_offered_idx on public.orders (offered_until) where status = 'requested' and offered_until is not null;

create function public.order_open_to(p_offered_to uuid, p_offered_until timestamptz, p_courier uuid) returns boolean
language sql stable set search_path = '' as $$
  select p_offered_until is null or p_offered_until <= now() or p_offered_to is not distinct from p_courier
$$;

-- Free: on shift, paid today, seen in the last 10 minutes, carrying nothing, and not looking at another offer.
create function public.nearest_free_courier(p_zone uuid, p_shop uuid, p_tried uuid[]) returns uuid
language sql stable security definer set search_path = '' as $$
  select c.id
    from public.couriers c
    join public.courier_locations l on l.courier_id = c.id and l.updated_at >= now() - interval '10 minutes'
    join public.shops s on s.id = p_shop
   where c.zone_id = p_zone and c.status = 'approved' and c.is_available
     and c.id <> all (p_tried)
     and public.courier_has_day_pass(c.id)
     and extensions.st_dwithin(s.location, l.location, public.setting_int('dispatch_radius_m'))
     and not exists (select 1 from public.orders o where o.courier_id = c.id and o.status in ('accepted', 'picked_up'))
     and not exists (select 1 from public.orders o where o.offered_to = c.id and o.status = 'requested' and o.offered_until > now())
   order by extensions.st_distance(s.location, l.location), c.id
   limit 1
$$;

-- Before the row is written, so that the notification for a new order already goes to one courier.
create function public.offer_new_order() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'requested' and public.setting_int('auto_dispatch') = 1 then
    -- Two shops asking together must not both pick the same courier.
    perform pg_advisory_xact_lock(hashtext('offer:' || new.zone_id::text));
    new.offered_to := public.nearest_free_courier(new.zone_id, new.shop_id, '{}');
    if new.offered_to is not null then
      new.offered_until := now() + make_interval(secs => public.setting_int('offer_seconds'));
      new.offer_tried := array[new.offered_to];
    end if;
  end if;
  return new;
end $$;
create trigger orders_offer before insert on public.orders for each row execute function public.offer_new_order();

-- Runs every 15 seconds. Returns how many offers moved on.
create function public.advance_offers() returns integer
language plpgsql security definer set search_path = '' as $$
declare v record; v_next uuid; v_tokens text[]; v_title text; n integer := 0;
begin
  for v in
    select o.id, o.status, o.zone_id, o.shop_id, o.offer_tried, o.delivery_fee_egp, s.name
      from public.orders o join public.shops s on s.id = o.shop_id
     where o.status = 'requested' and o.offered_until <= now()
     order by o.requested_at
       for update of o skip locked
  loop
    n := n + 1;
    v_next := null;
    if public.setting_int('auto_dispatch') = 1 and cardinality(v.offer_tried) < 3 then
      perform pg_advisory_xact_lock(hashtext('offer:' || v.zone_id::text));
      v_next := public.nearest_free_courier(v.zone_id, v.shop_id, v.offer_tried);
    end if;
    if v_next is not null then
      update public.orders
         set offered_to = v_next, offer_tried = offer_tried || v_next,
             offered_until = now() + make_interval(secs => public.setting_int('offer_seconds'))
       where id = v.id;
      v_tokens := public.user_push_tokens(v_next);
      v_title := 'أوردر جديد';
    else
      update public.orders set offered_to = null, offered_until = null where id = v.id;
      -- Those who had it alone have already heard.
      select coalesce(array_agg(t), '{}') into v_tokens
        from unnest(public.dispatch_push_tokens(v.id)) t
       where t not in (select token from public.push_tokens where user_id = any (v.offer_tried));
      v_title := 'أوردر مستني طيار';
    end if;
    perform public.send_push(v_tokens, v_title, v.name || ' · ' || v.delivery_fee_egp::text || ' جنيه',
      jsonb_build_object('order_id', v.id, 'status', v.status));
  end loop;
  return n;
end $$;

-- ------------------------------------------------------ the functions that must respect an offer
-- Changed as they stand, like in shop_staff. An expression that is not found stops the migration.
do $$
declare c record; v_old text; v_new text;
begin
  for c in select * from (values
      ('dispatch_push_tokens', 'and public.courier_has_day_pass(c.id)',
       'and public.courier_has_day_pass(c.id) and public.order_open_to(o.offered_to, o.offered_until, c.id)'),
      ('widen_dispatch', 'and o.widened_at is null',
       'and o.widened_at is null and (o.offered_until is null or o.offered_until <= now())'),
      ('accept_order', 'and zone_id = v_courier.zone_id
  returning', 'and zone_id = v_courier.zone_id
     and public.order_open_to(offered_to, offered_until, v_courier.id)
  returning'),
      ('accept_order', '  if not found then
    if exists', '  if not found then
    if exists (select 1 from public.orders where id = p_order and zone_id = v_courier.zone_id and status = ''requested'') then
      raise exception ''offer_passed'' using errcode = ''P0001'';
    end if;
    if exists')
    ) t (name, old_text, new_text)
  loop
    select pg_get_functiondef(p.oid) into strict v_old from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = c.name;
    v_new := replace(v_old, c.old_text, c.new_text);
    if v_new = v_old then raise exception 'nothing to change in %', c.name; end if;
    execute v_new;
  end loop;

  -- The courier's list also says until when an order is theirs alone, so its columns change.
  select pg_get_functiondef('public.courier_board()'::regprocedure) into v_old;
  for c in select * from (values
      ('has_receipt boolean)', 'has_receipt boolean, offer_until timestamp with time zone)'),
      ('o.receipt_at is not null', 'o.receipt_at is not null,
           case when o.offered_to = v_courier.id and o.offered_until > now() then o.offered_until end'),
      ('(o.status = ''requested'' and o.zone_id = v_courier.zone_id', '(o.status = ''requested'' and o.zone_id = v_courier.zone_id
            and public.order_open_to(o.offered_to, o.offered_until, v_courier.id)')
    ) t (old_text, new_text)
  loop
    v_new := replace(v_old, c.old_text, c.new_text);
    if v_new = v_old then raise exception 'nothing to change in courier_board: %', c.old_text; end if;
    v_old := v_new;
  end loop;
  drop function public.courier_board();
  execute v_new;
end $$;

-- ------------------------------------------------------ messages that go out once
create table public.sent_automations (
  key text primary key,
  sent_at timestamptz not null default now()
);
revoke all on public.sent_automations from anon, authenticated;
alter table public.sent_automations enable row level security;

-- True the first time only.
create function public.first_time(p_key text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.sent_automations (key) values (p_key) on conflict do nothing;
  return found;
end $$;

create function public.admin_push_tokens() returns text[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(t.token), '{}')
    from public.push_tokens t join public.profiles p on p.id = t.user_id where p.role = 'admin'
$$;

create function public.minutes_ar(p_minutes integer) returns text
language sql immutable set search_path = '' as $$
  select p_minutes::text || case when p_minutes between 3 and 10 then ' دقايق' else ' دقيقة' end
$$;

-- ------------------------------------------------------ late orders
-- Every minute. Once for each step an order is stuck in, and again if it goes to another courier.
create function public.alert_late_orders() returns integer
language plpgsql security definer set search_path = '' as $$
declare v record; v_body text; n integer := 0;
begin
  for v in
    select o.id, o.status, o.shop_id, o.courier_id, s.name, x.minutes,
           coalesce(nullif(trim(p.full_name), ''), 'الطيار') as courier
      from public.orders o
      join public.shops s on s.id = o.shop_id
      left join public.profiles p on p.id = o.courier_id
      cross join lateral (select
        case o.status when 'requested' then public.setting_int('late_accept_min')
                      when 'accepted' then public.setting_int('late_pickup_min')
                      else public.setting_int('late_delivery_min') end as minutes,
        case o.status when 'requested' then o.requested_at when 'accepted' then o.accepted_at else o.picked_up_at end as since) x
     where o.status in ('requested', 'accepted', 'picked_up')
       and x.since <= now() - make_interval(mins => x.minutes)
       and x.since > now() - interval '1 day'
  loop
    if public.first_time(concat_ws(':', 'late', v.id, v.status, v.courier_id)) then
      n := n + 1;
      v_body := case v.status
        when 'requested' then 'لسه مفيش طيار قبل الأوردر بعد ' || public.minutes_ar(v.minutes) || '.'
        when 'accepted' then v.courier || ' قبل الأوردر من ' || public.minutes_ar(v.minutes) || ' ولسه ما استلمهوش.'
        else 'الأوردر مع ' || v.courier || ' من ' || public.minutes_ar(v.minutes) || ' ولسه ما اتسلّمش.' end;
      perform public.send_push(public.shop_push_tokens(v.shop_id), 'أوردر متأخر', v_body,
        jsonb_build_object('order_id', v.id, 'status', v.status));
      perform public.send_push(public.admin_push_tokens(), 'أوردر متأخر · ' || v.name, v_body,
        jsonb_build_object('order_id', v.id, 'status', v.status));
    end if;
  end loop;
  return n;
end $$;

-- ------------------------------------------------------ the shop's day and subscription
-- To the owner only, like the monthly totals. From 11 at night to 11 at night, so that an order
-- delivered after the summary is in the next one. A day without orders sends nothing.
create function public.send_day_summaries(p_until timestamptz) returns integer
language plpgsql security definer set search_path = '' as $$
declare v record; n integer := 0;
begin
  if public.setting_int('day_summary') <> 1 then return 0; end if;
  for v in
    select s.id, s.owner_id,
           count(*) filter (where o.status = 'delivered') as delivered,
           count(*) filter (where o.status = 'cancelled') as cancelled,
           coalesce(sum(o.delivery_fee_egp) filter (where o.status = 'delivered'), 0) as fees,
           coalesce(sum(o.order_value_egp) filter (where o.status = 'delivered'), 0) as collected
      from public.orders o join public.shops s on s.id = o.shop_id
     where o.status in ('delivered', 'cancelled') and s.status = 'active'
       and coalesce(o.delivered_at, o.cancelled_at) >= p_until - interval '1 day'
       and coalesce(o.delivered_at, o.cancelled_at) < p_until
     group by s.id
  loop
    if public.first_time(concat_ws(':', 'day', v.id, (p_until at time zone 'Africa/Cairo')::date)) then
      n := n + 1;
      perform public.send_push(public.user_push_tokens(v.owner_id), 'ملخص يومك',
        concat_ws(' · ', 'اتسلّم: ' || v.delivered, case when v.cancelled > 0 then 'اتلغى: ' || v.cancelled end,
          'التوصيل: ' || trim_scale(v.fees) || ' جنيه',
          case when v.collected > 0 then 'تمن الطلبات: ' || trim_scale(v.collected) || ' جنيه' end),
        '{}'::jsonb);
    end if;
  end loop;
  return n;
end $$;

-- subscription_warning_days before the end (the day the app starts warning), and on the last day.
-- A shop that has already paid for the days after gets nothing.
create function public.remind_subscriptions(p_today date) returns integer
language plpgsql security definer set search_path = '' as $$
declare v record; n integer := 0;
begin
  for v in
    select s.id, s.owner_id, x.ends_on, x.ends_on - p_today + 1 as days_left
      from public.shops s
      join lateral (select max(b.ends_on) as ends_on from public.subscriptions b where b.shop_id = s.id) x on true
     where s.status = 'active' and x.ends_on - p_today + 1 in (1, public.setting_int('subscription_warning_days'))
  loop
    if public.first_time(concat_ws(':', 'subscription', v.id, v.ends_on, v.days_left)) then
      n := n + 1;
      perform public.send_push(public.user_push_tokens(v.owner_id),
        case when v.days_left = 1 then 'النهارده آخر يوم في اشتراكك' else 'اشتراكك قرّب يخلص' end,
        case when v.days_left = 1 then 'جدّده النهارده عشان تفضل تطلب طيارين بكرة.'
             else 'آخر يوم فيه ' || to_char(v.ends_on, 'FMDD/FMMM') || '. جدّده قبلها عشان الطلب ما يقفش.' end,
        '{}'::jsonb);
    end if;
  end loop;
  return n;
end $$;

-- On the hour. Cairo changes its clock twice a year and pg_cron does not, so the hour is checked here.
create function public.run_hourly_automations(p_now timestamptz default now()) returns void
language plpgsql security definer set search_path = '' as $$
declare v_hour integer := extract(hour from p_now at time zone 'Africa/Cairo');
begin
  if v_hour = 12 then perform public.remind_subscriptions((p_now at time zone 'Africa/Cairo')::date); end if;
  if v_hour = 23 then
    perform public.send_day_summaries(date_trunc('hour', p_now));
    delete from public.sent_automations where sent_at < now() - interval '60 days';
  end if;
end $$;

-- ------------------------------------------------------ privileges
revoke execute on function
  public.order_open_to(uuid, timestamptz, uuid), public.nearest_free_courier(uuid, uuid, uuid[]),
  public.offer_new_order(), public.advance_offers(), public.first_time(text), public.admin_push_tokens(),
  public.minutes_ar(integer), public.alert_late_orders(), public.send_day_summaries(timestamptz),
  public.remind_subscriptions(date), public.run_hourly_automations(timestamptz)
from anon, authenticated, public;
revoke execute on function
  public.courier_board(), public.admin_save_automations(boolean, integer, integer, integer, integer, boolean)
from anon, public;
grant execute on function
  public.courier_board(), public.admin_save_automations(boolean, integer, integer, integer, integer, boolean)
to authenticated;

-- ------------------------------------------------------ the clock
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    execute $c$ select cron.schedule('advance-offers', '15 seconds', 'select public.advance_offers()') $c$;
    execute $c$ select cron.schedule('late-orders', '* * * * *', 'select public.alert_late_orders()') $c$;
    execute $c$ select cron.schedule('hourly-automations', '0 * * * *', 'select public.run_hourly_automations()') $c$;
  end if;
end $$;
