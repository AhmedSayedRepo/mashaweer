-- An earlier order in the courier's hands delays this one only by what it really adds to the road.
-- It used to add ten minutes whatever its address, so two orders to the same door, five hundred metres
-- away, read "within 4 minutes" for one and "within 14" for the other.

-- Seconds the orders taken before this one may add to its arrival: the way through their drop-off
-- instead of straight to this one, and a short stop at each other door.
create function public.eta_earlier_s(p_order uuid, p_direct_s double precision)
returns double precision
language plpgsql stable security definer set search_path = '' as $$
declare
  o public.orders;
  b public.orders;
  r public.order_routes;
  v_from extensions.geography;
  v_via extensions.geography;
  v_doors extensions.geography[] := '{}';
  v_other_shop boolean;
  v_here boolean;
  v_metres double precision;
  v_s double precision;
  v_total double precision := 0;
begin
  select * into o from public.orders where id = p_order;
  if o.status = 'accepted' then
    select s.location into v_from from public.shops s where s.id = o.shop_id;
  else
    select l.location into v_from from public.courier_locations l where l.courier_id = o.courier_id;
  end if;

  for b in
    select * from public.orders x
     where x.courier_id = o.courier_id and x.id <> o.id and x.status in ('accepted', 'picked_up')
       and x.accepted_at < o.accepted_at
     order by x.accepted_at limit 2
  loop
    -- Without their pin we don't know where it goes: the old ten minutes.
    if not public.order_has_pin(b.id) then
      v_total := v_total + 600;
      continue;
    end if;
    -- Still waiting at another shop: the courier may go there first.
    v_other_shop := b.status = 'accepted' and b.shop_id <> o.shop_id;
    v_here := extensions.st_dwithin(b.dropoff_location, o.dropoff_location, 150);
    -- Same door as this one, or as one already counted: nothing more.
    if not v_other_shop and (v_here or exists (
         select 1 from unnest(v_doors) d where extensions.st_dwithin(d, b.dropoff_location, 150))) then
      continue;
    end if;

    v_via := v_from;
    v_metres := 0;
    if v_other_shop then
      select s.location into v_via from public.shops s where s.id = b.shop_id;
      v_metres := extensions.st_distance(v_from, v_via);
    end if;
    v_metres := v_metres + extensions.st_distance(v_via, b.dropoff_location)
              + extensions.st_distance(b.dropoff_location, o.dropoff_location)
              - extensions.st_distance(v_from, o.dropoff_location);
    -- The same guess as without an answer from the road: longer than straight, at 20 km an hour.
    v_s := greatest(0, v_metres) * 1.4 / 5.5;

    -- Both on the way: the road's own answer for the earlier door knows the long ways around.
    if b.status = 'picked_up' and o.status = 'picked_up' then
      select * into r from public.order_routes
       where order_id = b.id and status = 'picked_up' and answered_at is not null;
      if r.to_customer_s is not null then
        v_s := greatest(v_s, r.to_customer_s * public.eta_pace(r.source)
                 + extensions.st_distance(b.dropoff_location, o.dropoff_location) * 1.4 / 5.5 - p_direct_s);
      end if;
    end if;

    if v_other_shop then v_s := v_s + public.eta_handover_s(b.shop_id); end if;
    if not v_here then v_s := v_s + 120; end if;
    v_total := v_total + v_s;
    v_doors := v_doors || b.dropoff_location;
  end loop;
  return v_total;
end $$;
revoke execute on function public.eta_earlier_s(uuid, double precision) from anon, authenticated, public;

-- A range, never one minute: the courier at the shop, and the order at the customer.
create or replace function public.order_eta(p_order uuid)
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
  v_earlier double precision;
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
  v_earlier := public.eta_earlier_s(o.id, v_customer_s);
  arrive_from := v_base + make_interval(secs => v_total * 0.85);
  arrive_to := v_base + make_interval(secs => v_total * 1.25 + 120 + v_earlier);
  traffic := coalesce(r.source = 'traffic', false);
  if coalesce(pickup_from, arrive_from) is not null then return next; end if;
end $$;
