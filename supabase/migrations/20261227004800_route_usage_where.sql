-- The API's database role runs with safeupdate, which refuses an UPDATE or DELETE without WHERE, also
-- inside our own functions. claim_order_route had two, so every call from the order-eta function
-- failed and customers only ever got the straight-line estimate.
create or replace function public.claim_order_route(p_order uuid)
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
         traffic_calls = case when u.day = (now() at time zone 'utc')::date then u.traffic_calls else 0 end
   where u.only_row;
  select u.traffic_calls < public.setting_int('eta_traffic_daily_cap'),
         -- The volunteers' server allows one question a second.
         u.last_road_at < clock_timestamp() - interval '1100 milliseconds'
    into v_traffic, v_road from public.route_usage u;
  update public.route_usage u
     set traffic_calls = u.traffic_calls + v_traffic::integer,
         last_road_at = case when v_road then clock_timestamp() else u.last_road_at end
   where u.only_row;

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
