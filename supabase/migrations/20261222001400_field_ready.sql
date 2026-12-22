-- Before the street trial: rescuing an order whose courier vanished, telling a courier about an
-- order the admin gave them, positions saved while offline, and the courier's own day.

-- ------------------------------------------------------ tracking code
-- A courier can read the open orders of the zone, so the customer's tracking code must not be a
-- readable column: with it, they could follow the order after someone else took it. The shop gets
-- the code from shop_order_share(). A column added to orders later needs its own grant here.
revoke select on public.orders from authenticated;
grant select (id, shop_id, courier_id, zone_id, dropoff_location, dropoff_address, order_value_egp,
              delivery_fee_egp, note, status, requested_at, accepted_at, picked_up_at, delivered_at, cancelled_at)
  on public.orders to authenticated;

-- These two return the whole order to the courier, so they leave the code out.
create or replace function public.accept_order(p_order uuid) returns public.orders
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
  if not v_courier.is_available then
    raise exception 'courier_not_available' using errcode = 'P0001';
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
  v_order.track_token := null;
  return v_order;
end $$;

create or replace function public.advance_order(p_order uuid, p_status public.order_status) returns public.orders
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
  v_order.track_token := null;
  return v_order;
end $$;

-- ------------------------------------------------------ rescuing an order
-- The shop (or an admin) may cancel until pick-up. After it, only an admin can.
create or replace function public.cancel_order(p_order uuid) returns public.orders
language plpgsql security definer set search_path = '' as $$
declare v_order public.orders;
begin
  update public.orders o
     set status = 'cancelled', cancelled_at = now()
   where o.id = p_order
     and ((public.is_admin() and o.status in ('requested', 'accepted', 'picked_up'))
          or (o.status in ('requested', 'accepted') and exists (
              select 1 from public.shops s where s.id = o.shop_id and s.owner_id = auth.uid())))
  returning * into v_order;

  if not found then
    if not public.can_see_order(p_order) then
      raise exception 'order_not_found' using errcode = 'P0002';
    end if;
    raise exception 'order_cannot_be_cancelled' using errcode = 'P0001';
  end if;
  return v_order;
end $$;

-- Moves an order from one courier to another, who starts again from the pick-up. p_from is the
-- courier the admin saw on the order: if that changed meanwhile, nothing happens.
create function public.admin_reassign_order(p_order uuid, p_from uuid, p_to uuid) returns public.orders
language plpgsql security definer set search_path = '' as $$
declare v_order public.orders;
begin
  if not public.is_admin() then raise exception 'admin_only' using errcode = '42501'; end if;
  if not exists (select 1 from public.couriers where id = p_to and status = 'approved') then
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
end $$;

-- Closes a delivery the courier made but could not record (dead phone, lost signal).
create function public.admin_complete_order(p_order uuid) returns public.orders
language plpgsql security definer set search_path = '' as $$
declare v_order public.orders;
begin
  if not public.is_admin() then raise exception 'admin_only' using errcode = '42501'; end if;
  update public.orders set status = 'delivered', delivered_at = now()
   where id = p_order and status = 'picked_up'
  returning * into v_order;
  if not found then
    if exists (select 1 from public.orders where id = p_order) then
      raise exception 'invalid_status_transition' using errcode = 'P0001';
    end if;
    raise exception 'order_not_found' using errcode = 'P0002';
  end if;
  return v_order;
end $$;

-- The history also gets a row when only the courier changes (accepted -> accepted).
create or replace function public.log_order_event() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status or new.courier_id is distinct from old.courier_id then
    insert into public.order_events (order_id, status, actor_id)
    values (new.id, new.status, auth.uid());
  end if;
  return new;
end $$;

-- ------------------------------------------------------ notifications
create function public.user_push_tokens(p_user uuid) returns text[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(token), '{}') from public.push_tokens where user_id = p_user
$$;

-- As before, plus: a courier who gets an order from the admin, or loses one, is told.
create or replace function public.notify_order_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_shop public.shops;
  v_courier_name text;
  v_shop_tokens text[];
  v_data jsonb := jsonb_build_object('order_id', new.id, 'status', new.status);
begin
  select * into v_shop from public.shops where id = new.shop_id;
  v_shop_tokens := public.user_push_tokens(v_shop.owner_id);
  select nullif(full_name, '') into v_courier_name from public.profiles where id = new.courier_id;

  if tg_op = 'INSERT' then
    perform public.send_push(public.dispatch_push_tokens(new.id), 'أوردر جديد',
      v_shop.name || ' · ' || new.delivery_fee_egp::text || ' جنيه', v_data);
    return new;
  end if;

  if old.courier_id is not null and new.courier_id is distinct from old.courier_id then
    perform public.send_push(public.user_push_tokens(old.courier_id), 'الأوردر راح لطيار تاني',
      'الإدارة حوّلت أوردر ' || v_shop.name || ' لطيار تاني.', v_data);
  end if;

  if new.status = 'accepted' then
    perform public.send_push(v_shop_tokens, 'طيار قبل الأوردر',
      coalesce(v_courier_name, 'الطيار') || ' جاي يستلم.', v_data);
    -- The courier did not press accept themselves.
    if new.courier_id is distinct from auth.uid() then
      perform public.send_push(public.user_push_tokens(new.courier_id), 'الإدارة ادّتك أوردر',
        'روح استلم من ' || v_shop.name || '.', v_data);
    end if;
  elsif new.status = 'picked_up' then
    perform public.send_push(v_shop_tokens, 'الأوردر خرج',
      coalesce(v_courier_name, 'الطيار') || ' استلم الأوردر وفي الطريق.', v_data);
  elsif new.status = 'delivered' then
    perform public.send_push(v_shop_tokens, 'اتسلّم',
      'الأوردر وصل للعميل.', v_data);
  elsif new.status = 'cancelled' and new.courier_id is not null then
    perform public.send_push(public.user_push_tokens(new.courier_id),
      'الأوردر اتلغى', 'أوردر ' || v_shop.name || ' اتلغى.', v_data);
  end if;
  return new;
end $$;

-- ------------------------------------------- positions saved while offline
-- The courier app keeps its points while there is no network and sends them here later, each with
-- the time it was taken: [{"lat": .., "lng": .., "at": ".."}, ..]. Returns how many were usable.
create function public.save_my_locations(p_points jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := auth.uid();
  v_interval interval := make_interval(secs => public.setting_int('ping_store_interval_s'));
  v_count integer := 0;
  v_last_at timestamptz;
  v_last extensions.geography;
  v_point extensions.geography;
  v_lat double precision;
  v_lng double precision;
  v_at timestamptz;
  p jsonb;
begin
  if not exists (select 1 from public.couriers where id = v_me and status = 'approved') then
    raise exception 'not_a_courier_account' using errcode = '42501';
  end if;
  if jsonb_typeof(p_points) is distinct from 'array' or jsonb_array_length(p_points) > 500 then
    raise exception 'invalid_location' using errcode = '22023';
  end if;

  for p in select value from jsonb_array_elements(p_points) loop
    begin
      v_lat := (p ->> 'lat')::double precision;
      v_lng := (p ->> 'lng')::double precision;
      v_at := (p ->> 'at')::timestamptz;
    exception when others then
      continue;
    end;
    -- A null or NaN fails these too. Points older than a shift are of no use to anyone.
    if (v_lat between -90 and 90 and v_lng between -180 and 180
        and v_at between now() - interval '24 hours' and now() + interval '1 minute') is not true then
      continue;
    end if;
    v_count := v_count + 1;
    v_point := extensions.st_setsrid(extensions.st_makepoint(v_lng, v_lat), 4326)::extensions.geography;

    -- Only into the trail of an order they were carrying at that moment.
    insert into public.location_pings (order_id, courier_id, location, recorded_at)
    select o.id, v_me, v_point, v_at
      from public.orders o
     where o.courier_id = v_me and o.accepted_at <= v_at
       and coalesce(o.delivered_at, o.cancelled_at, 'infinity') >= v_at
       and not exists (select 1 from public.location_pings g
                        where g.order_id = o.id and g.recorded_at > v_at - v_interval and g.recorded_at < v_at + v_interval);

    if v_last_at is null or v_at > v_last_at then
      v_last_at := v_at;
      v_last := v_point;
    end if;
  end loop;

  if v_last_at is not null then
    insert into public.courier_locations as l (courier_id, location, updated_at)
    values (v_me, v_last, least(v_last_at, now()))
    on conflict (courier_id) do update set location = excluded.location, updated_at = excluded.updated_at
      where l.updated_at < excluded.updated_at;
  end if;
  return v_count;
end $$;

-- ------------------------------------------------------ the courier's day
create function public.my_day_summary() returns table (delivered integer, fees_egp numeric)
language sql stable security definer set search_path = '' as $$
  select count(*)::integer, coalesce(sum(o.delivery_fee_egp), 0)
    from public.orders o
   where o.courier_id = auth.uid() and o.status = 'delivered'
     and (o.delivered_at at time zone 'Africa/Cairo')::date = public.cairo_today()
$$;

-- ------------------------------------------------------ old trails
-- purge_old_location_pings() had nothing calling it. The admin records day passes every working
-- day, so that is when it runs: no scheduler to set up in each project.
create or replace function public.record_day_pass(
  p_courier uuid, p_amount numeric, p_method public.payment_method default 'cash', p_date date default null
) returns public.courier_day_passes
language plpgsql security definer set search_path = '' as $$
declare v public.courier_day_passes;
begin
  if not public.is_admin() then raise exception 'admin_only' using errcode = '42501'; end if;
  insert into public.courier_day_passes (courier_id, pass_date, amount_egp, method, recorded_by)
  values (p_courier, coalesce(p_date, public.cairo_today()), p_amount, p_method, auth.uid())
  returning * into v;
  begin
    perform public.purge_old_location_pings();
  exception when others then
    raise warning 'purge_old_location_pings failed: %', sqlerrm;
  end;
  return v;
end $$;

-- ------------------------------------------------------ privileges
revoke execute on function public.user_push_tokens(uuid) from anon, authenticated, public;
revoke execute on function public.admin_reassign_order(uuid, uuid, uuid) from anon, public;
revoke execute on function public.admin_complete_order(uuid) from anon, public;
revoke execute on function public.save_my_locations(jsonb) from anon, public;
revoke execute on function public.my_day_summary() from anon, public;
grant execute on function public.admin_reassign_order(uuid, uuid, uuid) to authenticated;
grant execute on function public.admin_complete_order(uuid) to authenticated;
grant execute on function public.save_my_locations(jsonb) to authenticated;
grant execute on function public.my_day_summary() to authenticated;
