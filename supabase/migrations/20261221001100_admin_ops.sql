-- Phase 3: admin live map, manual assignment, reports, and courier documents.

-- ------------------------------------------------------------- live map
-- Every approved courier with their last known position (null until the app sends one).
create function public.admin_map_couriers()
returns table (
  courier_id uuid, full_name text, phone text, plate_number text, zone_name text,
  is_available boolean, has_day_pass boolean,
  lat double precision, lng double precision, seen_at timestamptz,
  active_order uuid
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admin_only' using errcode = '42501'; end if;
  return query
    select c.id, p.full_name, p.phone, c.plate_number, z.name,
           c.is_available, public.courier_has_day_pass(c.id),
           extensions.st_y(l.location::extensions.geometry),
           extensions.st_x(l.location::extensions.geometry),
           l.updated_at,
           (select o.id from public.orders o
             where o.courier_id = c.id and o.status in ('accepted', 'picked_up')
             order by o.accepted_at desc limit 1)
      from public.couriers c
      join public.profiles p on p.id = c.id
      left join public.zones z on z.id = c.zone_id
      left join public.courier_locations l on l.courier_id = c.id
     where c.status = 'approved'
     order by p.full_name;
end $$;

-- Orders that are still moving: where they start (the shop) and where they go.
create function public.admin_map_orders()
returns table (
  order_id uuid, status public.order_status, shop_name text,
  shop_lat double precision, shop_lng double precision,
  dropoff_lat double precision, dropoff_lng double precision, dropoff_address text,
  courier_id uuid, requested_at timestamptz
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admin_only' using errcode = '42501'; end if;
  return query
    select o.id, o.status, s.name,
           extensions.st_y(s.location::extensions.geometry), extensions.st_x(s.location::extensions.geometry),
           extensions.st_y(o.dropoff_location::extensions.geometry), extensions.st_x(o.dropoff_location::extensions.geometry),
           o.dropoff_address, o.courier_id, o.requested_at
      from public.orders o
      join public.shops s on s.id = o.shop_id
     where o.status in ('requested', 'accepted', 'picked_up')
     order by o.requested_at;
end $$;

-- ---------------------------------------------------- manual assignment
-- When nobody accepts, the admin calls a courier and gives them the order. Same rule as
-- accept_order (only a 'requested' order, first writer wins), but the admin picks the courier.
create function public.admin_assign_order(p_order uuid, p_courier uuid) returns public.orders
language plpgsql security definer set search_path = '' as $$
declare v_order public.orders;
begin
  if not public.is_admin() then raise exception 'admin_only' using errcode = '42501'; end if;
  if not exists (select 1 from public.couriers where id = p_courier and status = 'approved') then
    raise exception 'courier_not_approved' using errcode = 'P0001';
  end if;

  update public.orders
     set status = 'accepted', courier_id = p_courier, accepted_at = now()
   where id = p_order and status = 'requested'
  returning * into v_order;

  if not found then
    if exists (select 1 from public.orders where id = p_order) then
      raise exception 'order_already_taken' using errcode = 'P0001';
    end if;
    raise exception 'order_not_found' using errcode = 'P0002';
  end if;
  return v_order;
end $$;

-- --------------------------------------------------------------- reports
-- Orders by their request day (Cairo), and Mashaweer's own income in the same days:
-- subscriptions by the day they were recorded, day passes by the day they cover.
create function public.admin_report(p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v jsonb;
begin
  if not public.is_admin() then raise exception 'admin_only' using errcode = '42501'; end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 366 then
    raise exception 'invalid_range' using errcode = 'P0001';
  end if;

  with o as (
    select x.*, (x.requested_at at time zone 'Africa/Cairo')::date as day
      from public.orders x
     where (x.requested_at at time zone 'Africa/Cairo')::date between p_from and p_to
  ),
  d as (
    select * from o where status = 'delivered'
  )
  select jsonb_build_object(
    'from', p_from,
    'to', p_to,
    'totals', (
      select jsonb_build_object(
        'orders', count(*),
        'delivered', count(*) filter (where status = 'delivered'),
        'cancelled', count(*) filter (where status = 'cancelled'),
        'open', count(*) filter (where status in ('requested', 'accepted', 'picked_up')),
        'delivery_fees', coalesce(sum(delivery_fee_egp) filter (where status = 'delivered'), 0),
        'avg_accept_min', round((avg(extract(epoch from accepted_at - requested_at)) / 60)::numeric, 1),
        'avg_delivery_min', round((avg(extract(epoch from delivered_at - requested_at)) filter (where status = 'delivered') / 60)::numeric, 1)
      ) from o
    ),
    'days', coalesce((
      select jsonb_agg(jsonb_build_object(
               'day', day, 'orders', n, 'delivered', delivered, 'cancelled', cancelled) order by day)
        from (select day, count(*) as n,
                     count(*) filter (where status = 'delivered') as delivered,
                     count(*) filter (where status = 'cancelled') as cancelled
                from o group by day) t
    ), '[]'::jsonb),
    'shops', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', shop_id, 'name', name, 'orders', n, 'delivered', delivered, 'cancelled', cancelled,
               'avg_delivery_min', avg_min) order by n desc, name)
        from (select o.shop_id, s.name, count(*) as n,
                     count(*) filter (where o.status = 'delivered') as delivered,
                     count(*) filter (where o.status = 'cancelled') as cancelled,
                     round((avg(extract(epoch from o.delivered_at - o.requested_at))
                             filter (where o.status = 'delivered') / 60)::numeric, 1) as avg_min
                from o join public.shops s on s.id = o.shop_id
               group by o.shop_id, s.name) t
    ), '[]'::jsonb),
    'couriers', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', courier_id, 'name', full_name, 'plate', plate_number, 'delivered', delivered,
               'fees', fees, 'avg_delivery_min', avg_min) order by delivered desc, full_name)
        from (select d.courier_id, p.full_name, c.plate_number, count(*) as delivered,
                     sum(d.delivery_fee_egp) as fees,
                     round((avg(extract(epoch from d.delivered_at - d.picked_up_at)) / 60)::numeric, 1) as avg_min
                from d join public.couriers c on c.id = d.courier_id
                       join public.profiles p on p.id = c.id
               group by d.courier_id, p.full_name, c.plate_number) t
    ), '[]'::jsonb),
    'income', jsonb_build_object(
      'subscriptions', (select coalesce(sum(amount_egp), 0) from public.subscriptions
                         where (created_at at time zone 'Africa/Cairo')::date between p_from and p_to),
      'subscriptions_count', (select count(*) from public.subscriptions
                         where (created_at at time zone 'Africa/Cairo')::date between p_from and p_to),
      'day_passes', (select coalesce(sum(amount_egp), 0) from public.courier_day_passes
                      where pass_date between p_from and p_to),
      'day_passes_count', (select count(*) from public.courier_day_passes
                      where pass_date between p_from and p_to)
    )
  ) into v;
  return v;
end $$;

-- ----------------------------------------------------- courier documents
-- Private bucket: a courier uploads their own ID and licence photos under <their id>/,
-- and only that courier and admins can read them.
insert into storage.buckets (id, name, public)
values ('courier-docs', 'courier-docs', false)
on conflict (id) do nothing;

create policy courier_docs_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'courier-docs' and (storage.foldername(name))[1] = auth.uid()::text);
create policy courier_docs_update on storage.objects for update to authenticated
  using (bucket_id = 'courier-docs' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'courier-docs' and (storage.foldername(name))[1] = auth.uid()::text);
create policy courier_docs_select on storage.objects for select to authenticated
  using (bucket_id = 'courier-docs' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));

-- Saves where the courier's photo is. The path must be inside their own folder.
create function public.set_my_courier_doc(p_kind text, p_path text) returns public.couriers
language plpgsql security definer set search_path = '' as $$
declare v public.couriers;
begin
  if p_kind not in ('national_id', 'license')
     or p_path is null or p_path not like auth.uid()::text || '/%' or p_path like '%..%' then
    raise exception 'invalid_document' using errcode = 'P0001';
  end if;
  update public.couriers
     set national_id_path = case when p_kind = 'national_id' then p_path else national_id_path end,
         license_path = case when p_kind = 'license' then p_path else license_path end
   where id = auth.uid()
  returning * into v;
  if not found then raise exception 'not_a_courier_account' using errcode = '42501'; end if;
  return v;
end $$;

-- ------------------------------------------------------------ privileges
revoke execute on function public.admin_map_couriers() from anon, public;
revoke execute on function public.admin_map_orders() from anon, public;
revoke execute on function public.admin_assign_order(uuid, uuid) from anon, public;
revoke execute on function public.admin_report(date, date) from anon, public;
revoke execute on function public.set_my_courier_doc(text, text) from anon, public;
grant execute on function public.admin_map_couriers() to authenticated;
grant execute on function public.admin_map_orders() to authenticated;
grant execute on function public.admin_assign_order(uuid, uuid) to authenticated;
grant execute on function public.admin_report(date, date) to authenticated;
grant execute on function public.set_my_courier_doc(text, text) to authenticated;
