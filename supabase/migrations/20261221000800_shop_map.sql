-- Phase 2: what the shop app needs for its maps. The shop's own point (to centre the drop-off
-- picker) and one order's points (shop, drop-off, courier) for the tracking map.

create function public.my_shop_location()
returns table (lat double precision, lng double precision)
language sql stable security definer set search_path = '' as $$
  select extensions.st_y(s.location::extensions.geometry), extensions.st_x(s.location::extensions.geometry)
    from public.shops s
   where s.owner_id = auth.uid()
$$;

-- One of the caller's orders, with the courier's last position only while the order is live.
create function public.shop_order_map(p_order uuid)
returns table (
  id uuid, status public.order_status, dropoff_address text,
  shop_lat double precision, shop_lng double precision,
  dropoff_lat double precision, dropoff_lng double precision,
  courier_name text, courier_phone text, courier_plate text,
  courier_lat double precision, courier_lng double precision, courier_seen_at timestamptz,
  requested_at timestamptz, accepted_at timestamptz, picked_up_at timestamptz, delivered_at timestamptz
)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare v_live boolean;
begin
  if not exists (select 1 from public.orders o join public.shops s on s.id = o.shop_id
                  where o.id = p_order and s.owner_id = auth.uid()) then
    raise exception 'order_not_found' using errcode = 'P0002';
  end if;
  return query
    select o.id, o.status, o.dropoff_address,
           extensions.st_y(s.location::extensions.geometry), extensions.st_x(s.location::extensions.geometry),
           extensions.st_y(o.dropoff_location::extensions.geometry), extensions.st_x(o.dropoff_location::extensions.geometry),
           cp.full_name, cp.phone, cr.plate_number,
           case when o.status in ('accepted', 'picked_up') then extensions.st_y(l.location::extensions.geometry) end,
           case when o.status in ('accepted', 'picked_up') then extensions.st_x(l.location::extensions.geometry) end,
           case when o.status in ('accepted', 'picked_up') then l.updated_at end,
           o.requested_at, o.accepted_at, o.picked_up_at, o.delivered_at
      from public.orders o
      join public.shops s on s.id = o.shop_id
      left join public.couriers cr on cr.id = o.courier_id
      left join public.profiles cp on cp.id = o.courier_id
      left join public.courier_locations l on l.courier_id = o.courier_id
     where o.id = p_order;
end $$;

revoke execute on function public.my_shop_location() from anon, public;
revoke execute on function public.shop_order_map(uuid) from anon, public;
grant execute on function public.my_shop_location() to authenticated;
grant execute on function public.shop_order_map(uuid) to authenticated;
