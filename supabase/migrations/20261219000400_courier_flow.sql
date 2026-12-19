-- Courier side: availability, accepting (first one wins), and moving an order forward.

create function public.set_courier_availability(p_available boolean) returns public.couriers
language plpgsql security definer set search_path = '' as $$
declare v_courier public.couriers;
begin
  select * into v_courier from public.couriers where id = auth.uid();
  if not found then
    raise exception 'not_a_courier_account' using errcode = '42501';
  end if;
  if p_available then
    if v_courier.status <> 'approved' then
      raise exception 'courier_not_approved' using errcode = 'P0001';
    end if;
    if not public.courier_has_day_pass(v_courier.id) then
      raise exception 'day_pass_required' using errcode = 'P0001';
    end if;
  end if;
  update public.couriers set is_available = p_available where id = v_courier.id
  returning * into v_courier;
  return v_courier;
end $$;

-- One atomic UPDATE ... WHERE status = 'requested': with concurrent callers only one row
-- update succeeds; the rest see zero rows and get order_already_taken.
create function public.accept_order(p_order uuid) returns public.orders
language plpgsql security definer set search_path = '' as $$
declare
  v_courier public.couriers;
  v_order public.orders;
begin
  select * into v_courier from public.couriers where id = auth.uid();
  if not found then
    raise exception 'not_a_courier_account' using errcode = '42501';
  end if;
  if v_courier.status <> 'approved' then
    raise exception 'courier_not_approved' using errcode = 'P0001';
  end if;
  if not public.courier_has_day_pass(v_courier.id) then
    raise exception 'day_pass_required' using errcode = 'P0001';
  end if;

  update public.orders
     set status = 'accepted', courier_id = v_courier.id, accepted_at = now()
   where id = p_order and status = 'requested' and zone_id = v_courier.zone_id
  returning * into v_order;

  if not found then
    if exists (select 1 from public.orders where id = p_order and zone_id = v_courier.zone_id) then
      raise exception 'order_already_taken' using errcode = 'P0001';
    end if;
    raise exception 'order_not_found' using errcode = 'P0002';
  end if;
  return v_order;
end $$;

-- Courier moves their own order: accepted -> picked_up -> delivered.
create function public.advance_order(p_order uuid, p_status public.order_status) returns public.orders
language plpgsql security definer set search_path = '' as $$
declare v_order public.orders;
begin
  update public.orders
     set status = p_status,
         picked_up_at = case when p_status = 'picked_up' then now() else picked_up_at end,
         delivered_at = case when p_status = 'delivered' then now() else delivered_at end
   where id = p_order
     and courier_id = auth.uid()
     and ((status = 'accepted' and p_status = 'picked_up')
       or (status = 'picked_up' and p_status = 'delivered'))
  returning * into v_order;

  if not found then
    if not exists (select 1 from public.orders where id = p_order and courier_id = auth.uid()) then
      raise exception 'order_not_found' using errcode = 'P0002';
    end if;
    raise exception 'invalid_status_transition' using errcode = 'P0001';
  end if;
  return v_order;
end $$;

revoke execute on function public.set_courier_availability(boolean) from anon, public;
revoke execute on function public.accept_order(uuid) from anon, public;
revoke execute on function public.advance_order(uuid, public.order_status) from anon, public;
grant execute on function public.set_courier_availability(boolean) to authenticated;
grant execute on function public.accept_order(uuid) to authenticated;
grant execute on function public.advance_order(uuid, public.order_status) to authenticated;
