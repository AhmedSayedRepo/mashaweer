-- Two presses, or two people, at the same moment.
-- 1. A shop's order sent again after a lost answer is the same order, not a second one.
-- 2. An admin giving an order to a courier locks the courier first, as accept_order does.
-- 3. A courier's accept sent again is answered with the order, not "already taken".

alter table public.orders add column request_ref uuid;
grant select (request_ref) on public.orders to authenticated;
create unique index orders_request_ref_idx on public.orders (shop_id, request_ref)
  where request_ref is not null and status <> 'cancelled';

CREATE OR REPLACE FUNCTION public.accept_order(p_order uuid)
 RETURNS orders
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_courier public.couriers;
  v_order public.orders;
begin
  -- Locked: against the end of the shift, and so that two orders taken together are counted one after the other.
  select * into v_courier from public.couriers where id = auth.uid() for no key update;
  if not found then
    raise exception 'not_a_courier_account' using errcode = '42501';
  end if;
  if v_courier.status <> 'approved' then
    raise exception 'courier_not_approved' using errcode = 'P0001';
  end if;
  -- Already theirs: the answer to the first press was lost, so the press is answered again.
  select * into v_order from public.orders where id = p_order and courier_id = v_courier.id and status = 'accepted';
  if found then
    v_order.track_token := null;
    return v_order;
  end if;
  if not public.courier_has_day_pass(v_courier.id) then
    raise exception 'day_pass_required' using errcode = 'P0001';
  end if;
  if not v_courier.is_available then
    raise exception 'courier_not_available' using errcode = 'P0001';
  end if;
  if (select count(*) from public.orders where courier_id = v_courier.id and status in ('accepted', 'picked_up')) >= 10 then
    raise exception 'too_many_orders' using errcode = 'P0001';
  end if;

  update public.orders o
     set status = 'accepted', courier_id = v_courier.id, accepted_at = now()
   where o.id = p_order and o.status = 'requested' and o.zone_id = v_courier.zone_id
     and public.order_open_to(o.requested_at, o.offered_to, o.offered_until, v_courier.id)
     -- One that was offered to them stays theirs to take if they rode a little away meanwhile.
     and (o.offered_to is not distinct from v_courier.id or exists (
           select 1 from public.shops s left join public.courier_locations l on l.courier_id = v_courier.id
            where s.id = o.shop_id and public.order_reaches(o.requested_at, s.location, l.location, l.updated_at)))
  returning o.* into v_order;

  if not found then
    if exists (select 1 from public.orders o where o.id = p_order and o.zone_id = v_courier.zone_id and o.status = 'requested'
                and not public.order_open_to(o.requested_at, o.offered_to, o.offered_until, v_courier.id)) then
      raise exception 'offer_passed' using errcode = 'P0001';
    end if;
    if exists (select 1 from public.orders where id = p_order and zone_id = v_courier.zone_id and status = 'requested') then
      raise exception 'order_too_far' using errcode = 'P0001';
    end if;
    if exists (select 1 from public.orders where id = p_order and zone_id = v_courier.zone_id) then
      raise exception 'order_already_taken' using errcode = 'P0001';
    end if;
    raise exception 'order_not_found' using errcode = 'P0002';
  end if;
  v_order.track_token := null;
  return v_order;
end $function$;

CREATE OR REPLACE FUNCTION public.admin_assign_order(p_order uuid, p_courier uuid)
 RETURNS orders
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_order public.orders;
begin
  if not public.is_admin() then raise exception 'admin_only' using errcode = '42501'; end if;
  -- Locked, as accept_order does: a shift ending or a suspension at this moment waits for the order, or is seen.
  perform 1 from public.couriers where id = p_courier and status = 'approved' for no key update;
  if not found then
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
end $function$;

CREATE OR REPLACE FUNCTION public.admin_reassign_order(p_order uuid, p_from uuid, p_to uuid)
 RETURNS orders
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_order public.orders;
begin
  if not public.is_admin() then raise exception 'admin_only' using errcode = '42501'; end if;
  -- Locked, as accept_order does: a shift ending or a suspension at this moment waits for the order, or is seen.
  perform 1 from public.couriers where id = p_to and status = 'approved' for no key update;
  if not found then
    raise exception 'courier_not_approved' using errcode = 'P0001';
  end if;

  update public.orders
     set status = 'accepted', courier_id = p_to, accepted_at = now(), picked_up_at = null
   where id = p_order and status in ('accepted', 'picked_up') and courier_id = p_from and p_to <> p_from
  returning * into v_order;

  if not found then
    if exists (select 1 from public.orders where id = p_order) then
      raise exception 'order_changed' using errcode = 'P0001';
    end if;
    raise exception 'order_not_found' using errcode = 'P0002';
  end if;
  return v_order;
end $function$;

drop function public.request_courier(text, text, numeric, numeric, text, text, double precision, double precision, boolean);
CREATE OR REPLACE FUNCTION public.request_courier(p_dropoff_address text, p_customer_phone text, p_delivery_fee numeric, p_order_value numeric DEFAULT 0, p_customer_name text DEFAULT ''::text, p_note text DEFAULT ''::text, p_dropoff_lat double precision DEFAULT NULL::double precision, p_dropoff_lng double precision DEFAULT NULL::double precision, p_dropoff_rough boolean DEFAULT false, p_request_ref uuid DEFAULT NULL::uuid)
 RETURNS orders
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_lng double precision; v_lat double precision;
  v_order public.orders;
  v_pinned boolean := p_dropoff_lat is not null and p_dropoff_lng is not null;
  v_rough boolean := v_pinned and coalesce(p_dropoff_rough, false);
begin
  if p_request_ref is not null then
    -- The same press sent again: after the first one is done, it gets the order that one made.
    perform pg_advisory_xact_lock(hashtext('request:' || p_request_ref::text));
    select * into v_order from public.orders
     where shop_id = public.my_shop_id() and request_ref = p_request_ref and status <> 'cancelled';
    if found then return v_order; end if;
  end if;
  if v_pinned then
    v_lng := p_dropoff_lng; v_lat := p_dropoff_lat;
  else
    select extensions.st_x(location::extensions.geometry), extensions.st_y(location::extensions.geometry)
      into v_lng, v_lat
      from public.shops where id = public.my_shop_id();
    if not found then
      raise exception 'not_a_shop_account' using errcode = '42501';
    end if;
  end if;
  v_order := public.create_order(v_lng, v_lat, p_dropoff_address, p_customer_phone, p_delivery_fee,
                                 p_order_value, p_customer_name, p_note);
  if v_rough then
    update public.orders set dropoff_rough = true where id = v_order.id returning * into v_order;
  end if;
  if p_request_ref is not null then
    update public.orders set request_ref = p_request_ref where id = v_order.id returning * into v_order;
  end if;
  if p_customer_phone ~ '^\+[0-9]{10,15}$' then
    perform public.remember_customer(v_order.shop_id, p_customer_phone, p_customer_name, p_dropoff_address,
      case when v_pinned and not v_rough then v_lat end, case when v_pinned and not v_rough then v_lng end, true);
    update public.location_requests set order_id = v_order.id
     where shop_id = v_order.shop_id and phone = p_customer_phone and answered_at is null and created_at > now() - interval '1 day';
  end if;
  return v_order;
end $function$;

revoke execute on function public.request_courier(text, text, numeric, numeric, text, text, double precision, double precision, boolean, uuid) from public, anon;
grant execute on function public.request_courier(text, text, numeric, numeric, text, text, double precision, double precision, boolean, uuid) to authenticated;
