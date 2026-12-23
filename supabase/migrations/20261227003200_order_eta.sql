-- When will the order arrive? The order-eta Edge Function asks a routing service how long the road
-- takes, from the courier's last position, while they carry an order. What it answers is kept here, and
-- is corrected by how long real deliveries took at the same time of day.
--
-- Only points are ever sent out: no name, phone, address or order number.

-- The road that is left for each order on its way, as last answered.
create table public.order_routes (
  order_id uuid primary key references public.orders (id) on delete cascade,
  status public.order_status not null,
  asked_at timestamptz not null default now(),
  claimed_at timestamptz,
  answered_at timestamptz,
  source text check (source in ('traffic', 'road')),
  to_shop_s integer,
  to_customer_s integer,
  -- The first answer of this part of the trip: what the real time is compared with.
  first_at timestamptz,
  first_source text,
  first_s integer
);

-- What the road was said to take, and what it took.
create table public.eta_samples (
  order_id uuid not null references public.orders (id) on delete cascade,
  leg text not null check (leg in ('shop', 'customer')),
  shop_id uuid not null references public.shops (id) on delete cascade,
  source text not null,
  hour smallint not null,
  predicted_s integer not null check (predicted_s > 0),
  actual_s integer not null check (actual_s > 0),
  created_at timestamptz not null default now(),
  primary key (order_id, leg)
);
create index eta_samples_recent_idx on public.eta_samples (leg, source, created_at);

-- How much of the free services was used: one row.
create table public.route_usage (
  only_row boolean primary key default true check (only_row),
  day date not null default (now() at time zone 'utc')::date,
  traffic_calls integer not null default 0,
  last_road_at timestamptz not null default '-infinity'
);
insert into public.route_usage default values;

alter table public.order_routes enable row level security;
alter table public.eta_samples enable row level security;
alter table public.route_usage enable row level security;
revoke all on public.order_routes, public.eta_samples, public.route_usage from anon, authenticated;

insert into public.app_settings (key, value) values
  ('eta_refresh_traffic_s', '90'),
  ('eta_refresh_road_s', '120'),
  -- The free plan allows 2,500 a day. Past this the road without traffic is used until the next day.
  ('eta_traffic_daily_cap', '2300')
on conflict (key) do nothing;

-- ------------------------------------------------------ asking
-- An order without the customer's pin sits on the shop's own point.
create function public.order_has_pin(p_order uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select extensions.st_distance(o.dropoff_location, s.location) > 1
    from public.orders o join public.shops s on s.id = o.shop_id where o.id = p_order
$$;

-- Asks for the road again, unless it was asked a moment ago. Never stops the work that called it.
create function public.request_order_route(p_order uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_url text := public.setting_text('edge_functions_url');
begin
  insert into public.order_routes as r (order_id, status)
  select o.id, o.status from public.orders o
   where o.id = p_order and o.status in ('accepted', 'picked_up')
  on conflict (order_id) do update set asked_at = now()
   where r.asked_at < now() - make_interval(secs => case when r.source = 'road'
           then public.setting_int('eta_refresh_road_s') else public.setting_int('eta_refresh_traffic_s') end);
  if not found or v_url is null
     or not exists (select 1 from pg_catalog.pg_extension where extname = 'pg_net') then return; end if;
  execute 'select net.http_post(url := $1, body := $2, headers := $3)'
    using v_url || '/order-eta', jsonb_build_object('id', p_order), '{"Content-Type": "application/json"}'::jsonb;
exception when others then
  raise warning 'request_order_route failed: %', sqlerrm;
end $$;

create function public.courier_moved() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.request_order_route(o.id) from public.orders o
    where o.courier_id = new.courier_id and o.status in ('accepted', 'picked_up');
  return null;
end $$;
create trigger courier_locations_eta after insert or update on public.courier_locations
  for each row execute function public.courier_moved();

-- A new part of the trip: remember how the last one went, and ask for the new road at once.
create function public.order_eta_step() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  r public.order_routes;
  v_actual integer;
begin
  select * into r from public.order_routes where order_id = new.id;
  v_actual := extract(epoch from now() - r.first_at)::integer;
  -- Only what the courier pressed on time teaches us: not an order the admin closed, nor one forgotten open.
  if new.status in ('picked_up', 'delivered') and new.courier_id = auth.uid() and new.courier_id = old.courier_id
     and r.first_s > 0 and v_actual between 30 and 7200 then
    insert into public.eta_samples (order_id, leg, shop_id, source, hour, predicted_s, actual_s)
    values (new.id, case new.status when 'picked_up' then 'shop' else 'customer' end, new.shop_id, r.first_source,
            extract(hour from now() at time zone 'Africa/Cairo'), r.first_s, v_actual)
    on conflict do nothing;
  end if;
  delete from public.order_routes where order_id = new.id;
  if new.status in ('accepted', 'picked_up') then perform public.request_order_route(new.id); end if;
  return null;
exception when others then
  raise warning 'order_eta_step failed: %', sqlerrm;
  return null;
end $$;
create trigger orders_eta after update of status, courier_id on public.orders
  for each row when (new.status is distinct from old.status or new.courier_id is distinct from old.courier_id)
  execute function public.order_eta_step();

-- ------------------------------------------------------ the Edge Function's side
-- Hands out the points of a road that is waiting for an answer, once. Anyone can call the function with
-- an order's id, and gets nothing done: a road is only handed out after the database itself asked.
create function public.claim_order_route(p_order uuid)
returns table (
  status public.order_status, from_lat double precision, from_lng double precision,
  shop_lat double precision, shop_lng double precision, customer_lat double precision, customer_lng double precision,
  traffic_ok boolean, road_ok boolean
)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare v_traffic boolean; v_road boolean;
begin
  update public.order_routes r set claimed_at = now()
   where r.order_id = p_order and (r.claimed_at is null or r.claimed_at < r.asked_at)
     and exists (select 1 from public.orders o join public.courier_locations l on l.courier_id = o.courier_id
                  where o.id = p_order and o.status = r.status and l.updated_at > now() - interval '10 minutes');
  if not found then return; end if;

  -- One row, so two calls at the same moment take turns.
  update public.route_usage u
     set day = (now() at time zone 'utc')::date,
         traffic_calls = case when u.day = (now() at time zone 'utc')::date then u.traffic_calls else 0 end;
  select u.traffic_calls < public.setting_int('eta_traffic_daily_cap'),
         -- The volunteers' server allows one question a second.
         u.last_road_at < clock_timestamp() - interval '1100 milliseconds'
    into v_traffic, v_road from public.route_usage u;
  update public.route_usage u
     set traffic_calls = u.traffic_calls + v_traffic::integer,
         last_road_at = case when v_road then clock_timestamp() else u.last_road_at end;

  return query
    select o.status,
           extensions.st_y(l.location::extensions.geometry), extensions.st_x(l.location::extensions.geometry),
           case when o.status = 'accepted' then extensions.st_y(s.location::extensions.geometry) end,
           case when o.status = 'accepted' then extensions.st_x(s.location::extensions.geometry) end,
           case when public.order_has_pin(o.id) then extensions.st_y(o.dropoff_location::extensions.geometry) end,
           case when public.order_has_pin(o.id) then extensions.st_x(o.dropoff_location::extensions.geometry) end,
           v_traffic, v_road
      from public.orders o
      join public.shops s on s.id = o.shop_id
      join public.courier_locations l on l.courier_id = o.courier_id
     where o.id = p_order;
end $$;

create function public.save_order_route(
  p_order uuid, p_status public.order_status, p_source text, p_to_shop_s integer, p_to_customer_s integer
) returns void
language sql security definer set search_path = '' as $$
  update public.order_routes r
     set answered_at = now(), source = p_source, to_shop_s = p_to_shop_s, to_customer_s = p_to_customer_s,
         first_at = coalesce(r.first_at, now()), first_source = coalesce(r.first_source, p_source),
         first_s = coalesce(r.first_s, case p_status when 'accepted' then p_to_shop_s else p_to_customer_s end)
   where r.order_id = p_order and r.status = p_status
$$;

-- ------------------------------------------------------ the estimate
-- Real time against the road's own time, at this hour. With too few deliveries yet: a careful guess.
-- 'traffic' already knows the jams; 'road' is an empty street, so it is stretched, more in the busy hours.
create function public.eta_pace(p_source text) returns double precision
language sql stable security definer set search_path = '' as $$
  with h as (select extract(hour from now() at time zone 'Africa/Cairo')::integer as hour),
  s as (
    select e.actual_s::double precision / e.predicted_s as ratio,
           least(abs(e.hour - h.hour), 24 - abs(e.hour - h.hour)) <= 1 as near
      from public.eta_samples e, h
     where e.leg = 'customer' and e.source = p_source and e.created_at > now() - interval '60 days'
       and e.predicted_s >= 60
  )
  select least(4, greatest(0.6, coalesce(
    (select percentile_cont(0.5) within group (order by ratio) from s where near having count(*) >= 8),
    (select percentile_cont(0.5) within group (order by ratio) from s having count(*) >= 8),
    case when p_source <> 'road' then 1.0 when (select hour from h) between 14 and 21 then 1.6 else 1.3 end)))
$$;

-- Minutes the courier spends at this shop until the order is in their hands.
create function public.eta_handover_s(p_shop uuid) returns double precision
language sql stable security definer set search_path = '' as $$
  select least(1500, greatest(60, coalesce(
    (select percentile_cont(0.5) within group (order by e.actual_s - e.predicted_s)
       from public.eta_samples e
      where e.shop_id = p_shop and e.leg = 'shop' and e.created_at > now() - interval '60 days'
     having count(*) >= 5), 240)))
$$;

-- A range, never one minute: the courier at the shop, and the order at the customer.
create function public.order_eta(p_order uuid)
returns table (pickup_from timestamptz, pickup_to timestamptz, arrive_from timestamptz, arrive_to timestamptz, traffic boolean)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  o public.orders;
  r public.order_routes;
  v_shop extensions.geography;
  v_at extensions.geography;
  v_seen timestamptz;
  v_pin boolean;
  v_base timestamptz;
  v_pace double precision;
  v_shop_s double precision;
  v_customer_s double precision;
  v_total double precision;
  v_before integer;
begin
  select * into o from public.orders where id = p_order and status in ('accepted', 'picked_up');
  if not found then return; end if;
  select s.location into v_shop from public.shops s where s.id = o.shop_id;
  select l.location, l.updated_at into v_at, v_seen from public.courier_locations l where l.courier_id = o.courier_id;
  select * into r from public.order_routes where order_id = o.id and status = o.status and answered_at is not null;
  v_pin := public.order_has_pin(o.id);

  if r.order_id is not null then
    v_base := r.answered_at;
    v_pace := public.eta_pace(r.source);
    v_shop_s := r.to_shop_s * v_pace;
    v_customer_s := r.to_customer_s * v_pace;
  else
    -- No answer (yet): the straight line, longer by what streets add, at 20 km an hour.
    if v_at is null or v_seen < now() - interval '10 minutes' then return; end if;
    v_base := v_seen;
    v_shop_s := extensions.st_distance(v_at, v_shop) * 1.4 / 5.5;
    v_customer_s := extensions.st_distance(case o.status when 'accepted' then v_shop else v_at end, o.dropoff_location) * 1.4 / 5.5;
  end if;
  if not v_pin then v_customer_s := null; end if;

  if o.status = 'accepted' and v_shop_s is not null then
    pickup_from := v_base + make_interval(secs => v_shop_s * 0.85);
    pickup_to := v_base + make_interval(secs => v_shop_s * 1.25 + 60);
    v_total := v_shop_s + public.eta_handover_s(o.shop_id) + v_customer_s;
  elsif o.status = 'picked_up' then
    v_total := v_customer_s;
  end if;
  -- Orders the same courier took before this one may be delivered on the way.
  select least(count(*), 2) into v_before from public.orders b
   where b.courier_id = o.courier_id and b.id <> o.id and b.status in ('accepted', 'picked_up') and b.accepted_at < o.accepted_at;
  arrive_from := v_base + make_interval(secs => v_total * 0.85);
  arrive_to := v_base + make_interval(secs => v_total * 1.25 + 120 + 600 * v_before);
  traffic := coalesce(r.source = 'traffic', false);
  if coalesce(pickup_from, arrive_from) is not null then return next; end if;
end $$;

-- ------------------------------------------------------ who sees it
create function public.public_order_eta(p_token text)
returns table (arrive_from timestamptz, arrive_to timestamptz, traffic boolean)
language sql stable security definer set search_path = '' as $$
  select e.arrive_from, e.arrive_to, e.traffic
    from public.orders o cross join lateral public.order_eta(o.id) e
   where length(p_token) = 32 and o.track_token = p_token and e.arrive_from is not null
$$;

create function public.shop_order_etas()
returns table (order_id uuid, pickup_from timestamptz, pickup_to timestamptz, arrive_from timestamptz, arrive_to timestamptz, traffic boolean)
language sql stable security definer set search_path = '' as $$
  select o.id, e.pickup_from, e.pickup_to, e.arrive_from, e.arrive_to, e.traffic
    from public.orders o cross join lateral public.order_eta(o.id) e
   where o.shop_id = public.my_shop_id() and o.status in ('accepted', 'picked_up')
$$;

revoke execute on function public.order_has_pin(uuid), public.request_order_route(uuid), public.courier_moved(),
  public.order_eta_step(), public.claim_order_route(uuid),
  public.save_order_route(uuid, public.order_status, text, integer, integer),
  public.eta_pace(text), public.eta_handover_s(uuid), public.order_eta(uuid),
  public.public_order_eta(text), public.shop_order_etas() from anon, authenticated, public;
grant execute on function public.claim_order_route(uuid),
  public.save_order_route(uuid, public.order_status, text, integer, integer) to service_role;
grant execute on function public.public_order_eta(text) to anon, authenticated;
grant execute on function public.shop_order_etas() to authenticated;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    execute $c$ select cron.schedule('clean-eta-samples', '29 1 * * *', 'delete from public.eta_samples where created_at < now() - interval ''60 days''') $c$;
  end if;
end $$;
