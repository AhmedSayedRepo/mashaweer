-- What a courier may carry on one trip, whoever gives the order: their own press, the admin, or an order
-- that joins one of the same customer.
--  1. At most five orders.
--  2. A restaurant's order goes alone.
--  3. Another shop's order is added only when its door is near the doors of the ones in hand
--     (app_settings 'trip_range_m', 0 = no condition). A door that isn't known on the map isn't measured.
--  4. And only when, by the estimate, every order still reaches its door within its shop's delivery time,
--     counted from the shop asking (the standard time is now 40 minutes; the late alert is the one there is).
--     app_settings 'trip_time_from_pickup' = 1 counts it from the pickup instead.
-- The estimate is the same guess the arrival times use without the road's answer: streets are 1.4 times the
-- straight line, 20 km an hour, two minutes at a door. It can't promise what the road will do.

-- ------------------------------------------------------ restaurants
alter table public.shops add column is_restaurant boolean not null default false;
grant select (is_restaurant) on public.shops to authenticated;
update public.shops set is_restaurant = true where category ~* 'مطعم|مطاعم|restaurant';

create function public.mark_restaurant() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.category ~* 'مطعم|مطاعم|restaurant' then new.is_restaurant := true; end if;
  return new;
end $$;
revoke execute on function public.mark_restaurant() from anon, authenticated, public;
create trigger shops_mark_restaurant before insert on public.shops
  for each row execute function public.mark_restaurant();

create function public.admin_set_restaurant(p_shop uuid, p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admin_only' using errcode = '42501'; end if;
  update public.shops set is_restaurant = coalesce(p_on, false) where id = p_shop;
  if not found then raise exception 'user_not_found' using errcode = 'P0002'; end if;
end $$;
revoke execute on function public.admin_set_restaurant(uuid, boolean) from anon, public;
grant execute on function public.admin_set_restaurant(uuid, boolean) to authenticated;

-- ------------------------------------------------------ the rules
insert into public.app_settings (key, value) values ('trip_range_m', '1500') on conflict (key) do nothing;
insert into public.app_settings (key, value) values ('trip_time_from_pickup', '0') on conflict (key) do nothing;
update public.app_settings set value = '40', updated_at = now() where key = 'delivery_sla_min';

-- Why this order can't be added to what the courier holds, or null.
create function public.trip_problem(p_courier uuid, p_order uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  v_new public.orders;
  v_range integer := public.setting_int('trip_range_m');
  v_from_pickup boolean := coalesce(public.setting_int('trip_time_from_pickup') = 1, false);
  v_at extensions.geography;
  v_held integer;
  v record;
  v_s double precision := 0;
  v_picked jsonb := '{}';
  v_done uuid[] := '{}';
  v_start timestamptz;
begin
  select * into v_new from public.orders where id = p_order;
  if not found then return null; end if;
  select count(*) into v_held from public.orders
   where courier_id = p_courier and id <> p_order and status in ('accepted', 'picked_up');
  if v_held = 0 then return null; end if;
  if v_held >= 5 then return 'too_many_orders'; end if;
  if exists (select 1 from public.shops s where s.is_restaurant and s.id in (
       select v_new.shop_id union all
       select shop_id from public.orders where courier_id = p_courier and id <> p_order and status in ('accepted', 'picked_up'))) then
    return 'restaurant_order_alone';
  end if;

  -- The same customer of the same shop: one door, so there is nothing more to measure.
  if exists (select 1 from public.order_contacts c
               join public.order_contacts n on n.order_id = p_order and n.customer_phone = c.customer_phone
               join public.orders h on h.id = c.order_id
              where h.courier_id = p_courier and h.id <> p_order and h.status in ('accepted', 'picked_up')
                and h.shop_id = v_new.shop_id and c.customer_phone <> '') then
    return null;
  end if;

  if coalesce(v_range, 0) > 0 and public.order_has_pin(p_order) and exists (
       select 1 from public.orders h
        where h.courier_id = p_courier and h.id <> p_order and h.status in ('accepted', 'picked_up')
          and public.order_has_pin(h.id)
          and not extensions.st_dwithin(h.dropoff_location, v_new.dropoff_location, v_range)) then
    return 'order_out_of_range';
  end if;

  -- The way: from where the courier is (else the first shop), to every shop still to be visited, then from
  -- door to door, the nearest next.
  select l.location into v_at from public.courier_locations l
   where l.courier_id = p_courier and l.updated_at > now() - interval '10 minutes';
  for v in
    select o.id, o.shop_id, s.location
      from public.orders o join public.shops s on s.id = o.shop_id
     where (o.id = p_order or (o.courier_id = p_courier and o.status = 'accepted'))
     order by (o.id = p_order), o.accepted_at
  loop
    if v_picked ? v.shop_id::text then continue; end if;
    if v_at is not null then v_s := v_s + extensions.st_distance(v_at, v.location) * 1.4 / 5.5; end if;
    v_s := v_s + public.eta_handover_s(v.shop_id);
    v_at := v.location;
    v_picked := v_picked || jsonb_build_object(v.shop_id::text, v_s);
  end loop;

  loop
    select o.id, o.shop_id, o.picked_up_at, o.requested_at, o.dropoff_location, public.order_has_pin(o.id) as pinned,
           coalesce(s.sla_minutes, public.setting_int('delivery_sla_min')) as minutes
      into v
      from public.orders o join public.shops s on s.id = o.shop_id
     where (o.id = p_order or (o.courier_id = p_courier and o.status in ('accepted', 'picked_up')))
       and o.id <> all (v_done)
     order by case when v_at is null then 0 else extensions.st_distance(v_at, o.dropoff_location) end, o.requested_at
     limit 1;
    exit when not found;
    v_done := v_done || v.id;
    if v.pinned then
      if v_at is not null then v_s := v_s + extensions.st_distance(v_at, v.dropoff_location) * 1.4 / 5.5; end if;
      v_at := v.dropoff_location;
    else
      v_s := v_s + 600;
    end if;
    v_start := case when not v_from_pickup then v.requested_at
                    else coalesce(v.picked_up_at, now() + make_interval(secs => coalesce((v_picked ->> v.shop_id::text)::double precision, 0))) end;
    if now() + make_interval(secs => v_s) > v_start + make_interval(mins => v.minutes) then
      return 'trip_too_long';
    end if;
    v_s := v_s + 120;
  end loop;
  return null;
end $$;
revoke execute on function public.trip_problem(uuid, uuid) from anon, authenticated, public;

create function public.keep_trip_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_problem text;
begin
  -- Locked, as accept_order does, so that two orders taken together are seen by each other.
  perform 1 from public.couriers where id = new.courier_id for no key update;
  v_problem := public.trip_problem(new.courier_id, new.id);
  if v_problem is not null then raise exception '%', v_problem using errcode = 'P0001'; end if;
  return new;
end $$;
revoke execute on function public.keep_trip_rules() from anon, authenticated, public;
create trigger orders_trip_rules before update of status, courier_id on public.orders
  for each row when (new.courier_id is not null and new.status = 'accepted'
    and (old.status = 'requested' or old.courier_id is distinct from new.courier_id))
  execute function public.keep_trip_rules();

-- An order that would join by itself is left for others when the rules say no, rather than refusing the
-- one that was asked for. A restaurant's orders are never joined.
create or replace function pg_temp.patch(p_function regprocedure, p_from text, p_to text) returns void
language plpgsql as $$
declare v_old text := pg_get_functiondef(p_function); v_new text := replace(v_old, p_from, p_to);
begin
  if v_new = v_old then raise exception 'nothing to change in %', p_function; end if;
  execute v_new;
end $$;

select pg_temp.patch('public.find_same_courier(uuid, text)',
  'if public.setting_int(''join_same_customer'') is distinct from 1',
  'if (select is_restaurant from public.shops where id = p_shop) or public.setting_int(''join_same_customer'') is distinct from 1');
select pg_temp.patch('public.group_same_customer()',
  'if public.setting_int(''join_same_customer'') is distinct from 1 then return null; end if;',
  'if (select is_restaurant from public.shops where id = new.shop_id) or public.setting_int(''join_same_customer'') is distinct from 1 then return null; end if;');
