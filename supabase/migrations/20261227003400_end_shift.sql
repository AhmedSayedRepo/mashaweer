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

-- The way out for a courier who handed the money over while the shop forgot to confirm it. The money
-- stays on the courier until the shop does. An order in hand is moved or closed first.
create function public.admin_end_shift(p_courier uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_on boolean;
begin
  if not public.is_admin() then raise exception 'admin_only' using errcode = '42501'; end if;
  select is_available into v_on from public.couriers where id = p_courier for no key update;
  if not found then raise exception 'user_not_found' using errcode = 'P0002'; end if;
  if not v_on then return; end if;
  if exists (select 1 from public.orders where courier_id = p_courier and status in ('accepted', 'picked_up')) then
    raise exception 'courier_has_orders' using errcode = 'P0001';
  end if;
  update public.couriers set is_available = false where id = p_courier;
  perform public.send_push(public.user_push_tokens(p_courier), 'ورديتك انتهت', 'الإدارة أنهت ورديتك. لو لسه معاك فلوس لمحل، هتفضل مكتوبة عليك لحد ما يأكّد إنه استلمها.',
    jsonb_build_object('cash', true));
end $$;
revoke execute on function public.admin_end_shift(uuid) from anon, public;
grant execute on function public.admin_end_shift(uuid) to authenticated;

drop trigger couriers_admin_log on public.couriers;
create trigger couriers_admin_log after update or delete on public.couriers
  for each row execute function public.log_admin_action('status', 'plate_number', 'zone_id', 'is_available');
