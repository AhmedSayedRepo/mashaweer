-- Live tracking (last position + throttled per-order trail) and admin money actions.

create table public.courier_locations (
  courier_id uuid primary key references public.couriers (id) on delete cascade,
  location extensions.geography(point, 4326) not null,
  updated_at timestamptz not null default now()
);
create index courier_locations_geo_idx on public.courier_locations using gist (location);

create table public.location_pings (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders (id) on delete cascade,
  courier_id uuid not null references public.couriers (id) on delete cascade,
  location extensions.geography(point, 4326) not null,
  recorded_at timestamptz not null default now()
);
create index location_pings_order_idx on public.location_pings (order_id, recorded_at);
create index location_pings_age_idx on public.location_pings (recorded_at);

-- Called by the courier app. Updates the last position, and for each order the courier is
-- carrying stores a trail point if the previous one is older than ping_store_interval_s.
create function public.update_my_location(p_lng double precision, p_lat double precision)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_point extensions.geography := extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography;
  v_interval interval := make_interval(secs => public.setting_int('ping_store_interval_s'));
begin
  if not exists (select 1 from public.couriers where id = auth.uid() and status = 'approved') then
    raise exception 'not_a_courier_account' using errcode = '42501';
  end if;

  insert into public.courier_locations (courier_id, location, updated_at)
  values (auth.uid(), v_point, now())
  on conflict (courier_id) do update set location = excluded.location, updated_at = excluded.updated_at;

  insert into public.location_pings (order_id, courier_id, location)
  select o.id, auth.uid(), v_point
    from public.orders o
   where o.courier_id = auth.uid() and o.status in ('accepted', 'picked_up')
     and not exists (select 1 from public.location_pings p
                      where p.order_id = o.id and p.recorded_at > now() - v_interval);
end $$;

-- For the dispatch Edge Function (service role) and admins: available couriers with a
-- paid day pass within p_radius_m of the order's shop, nearest first.
create function public.nearby_available_couriers(p_order uuid, p_radius_m integer default null)
returns table (courier_id uuid, distance_m double precision)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (public.is_admin()
          or coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', '') = 'service_role') then
    raise exception 'admin_only' using errcode = '42501';
  end if;
  return query
    select c.id, extensions.st_distance(l.location, s.location)
      from public.orders o
      join public.shops s on s.id = o.shop_id
      join public.couriers c on c.zone_id = o.zone_id and c.status = 'approved' and c.is_available
      join public.courier_locations l on l.courier_id = c.id
     where o.id = p_order
       and public.courier_has_day_pass(c.id)
       and extensions.st_dwithin(l.location, s.location,
             coalesce(p_radius_m, public.setting_int('dispatch_radius_m')))
     order by 2;
end $$;

-- ----------------------------------------------------------------- admin
create function public.admin_set_shop_status(p_shop uuid, p_status public.shop_status)
returns public.shops
language plpgsql security definer set search_path = '' as $$
declare v public.shops;
begin
  if not public.is_admin() then raise exception 'admin_only' using errcode = '42501'; end if;
  update public.shops set status = p_status where id = p_shop returning * into v;
  return v;
end $$;

create function public.admin_set_courier_status(p_courier uuid, p_status public.courier_status)
returns public.couriers
language plpgsql security definer set search_path = '' as $$
declare v public.couriers;
begin
  if not public.is_admin() then raise exception 'admin_only' using errcode = '42501'; end if;
  update public.couriers
     set status = p_status,
         is_available = case when p_status = 'approved' then is_available else false end
   where id = p_courier returning * into v;
  return v;
end $$;

create function public.record_subscription_payment(
  p_shop uuid, p_amount numeric, p_starts_on date, p_ends_on date, p_method public.payment_method
) returns public.subscriptions
language plpgsql security definer set search_path = '' as $$
declare v public.subscriptions;
begin
  if not public.is_admin() then raise exception 'admin_only' using errcode = '42501'; end if;
  insert into public.subscriptions (shop_id, amount_egp, starts_on, ends_on, method, recorded_by)
  values (p_shop, p_amount, p_starts_on, p_ends_on, p_method, auth.uid())
  returning * into v;
  return v;
end $$;

create function public.record_day_pass(
  p_courier uuid, p_amount numeric, p_method public.payment_method default 'cash', p_date date default null
) returns public.courier_day_passes
language plpgsql security definer set search_path = '' as $$
declare v public.courier_day_passes;
begin
  if not public.is_admin() then raise exception 'admin_only' using errcode = '42501'; end if;
  insert into public.courier_day_passes (courier_id, pass_date, amount_egp, method, recorded_by)
  values (p_courier, coalesce(p_date, public.cairo_today()), p_amount, p_method, auth.uid())
  returning * into v;
  return v;
end $$;

-- Run daily (pg_cron in Supabase). Returns how many trail points were removed.
create function public.purge_old_location_pings() returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  delete from public.location_pings
   where recorded_at < now() - make_interval(days => public.setting_int('ping_retention_days'));
  get diagnostics n = row_count;
  return n;
end $$;

-- ------------------------------------------------------------ privileges
revoke all on public.courier_locations, public.location_pings from anon, authenticated;
grant select on public.courier_locations, public.location_pings to authenticated;
alter table public.courier_locations enable row level security;
alter table public.location_pings enable row level security;

create function public.shop_tracks_courier(p_courier uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.orders o join public.shops s on s.id = o.shop_id
    where o.courier_id = p_courier and s.owner_id = auth.uid()
      and o.status in ('accepted', 'picked_up'))
$$;

create policy locations_visible on public.courier_locations for select to authenticated
  using (courier_id = auth.uid() or public.is_admin() or public.shop_tracks_courier(courier_id));

create policy pings_visible on public.location_pings for select to authenticated
  using (public.is_admin() or exists (
    select 1 from public.orders o join public.shops s on s.id = o.shop_id
    where o.id = order_id and s.owner_id = auth.uid()));

revoke execute on all functions in schema public from anon, public;
grant execute on function
  public.update_my_location(double precision, double precision),
  public.admin_set_shop_status(uuid, public.shop_status),
  public.admin_set_courier_status(uuid, public.courier_status),
  public.record_subscription_payment(uuid, numeric, date, date, public.payment_method),
  public.record_day_pass(uuid, numeric, public.payment_method, date),
  public.nearby_available_couriers(uuid, integer)
to authenticated;
grant execute on function public.purge_old_location_pings() to service_role;
revoke execute on function public.purge_old_location_pings() from authenticated;
