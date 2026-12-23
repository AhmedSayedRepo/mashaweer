-- A courier can't end the shift with an order in hand, or with money that no shop confirmed yet.
-- What counts as money in hand is what courier_cash() shows as «معاك دلوقتي»: not a transfer, unless
-- the shop refused it, and not the money of a shop whose account was erased.
create or replace function public.set_courier_availability(p_available boolean) returns public.couriers
language plpgsql security definer set search_path = '' as $$
declare v_courier public.couriers;
begin
  -- Locked against accept_order below, so an order can't be accepted while the shift ends.
  select * into v_courier from public.couriers where id = auth.uid() for no key update;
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
  elsif v_courier.is_available then
    -- Orders first: one that is delivered in between has its money by the next check.
    if exists (select 1 from public.orders where courier_id = v_courier.id and status in ('accepted', 'picked_up')) then
      raise exception 'shift_has_orders' using errcode = 'P0001';
    end if;
    if exists (select 1 from public.courier_cash() c where c.transfer_state is null or c.transfer_state = 'refused') then
      raise exception 'shift_has_cash' using errcode = 'P0001';
    end if;
  end if;
  update public.couriers set is_available = p_available where id = v_courier.id
  returning * into v_courier;
  return v_courier;
end $$;

do $$
declare v_old text; v_new text;
begin
  select pg_get_functiondef('public.accept_order(uuid)'::regprocedure) into v_old;
  v_new := replace(v_old, 'select * into v_courier from public.couriers where id = auth.uid();',
    'select * into v_courier from public.couriers where id = auth.uid() for share;');
  if v_new = v_old then raise exception 'accept_order changed: lock the courier here too'; end if;
  execute v_new;
end $$;
