-- An order that nobody took for two minutes is open to every courier around, whoever has it as an offer,
-- and until someone takes it a courier reads only its area and what it pays: the customer's address, the
-- note, the name, the number and the point are for the one who took it.

update public.app_settings set value = '120', updated_at = now()
 where key = 'dispatch_widen_after_s' and value is distinct from '120'::jsonb;

create or replace function pg_temp.patch(p_function regprocedure, p_from text, p_to text) returns void
language plpgsql as $$
declare v_old text := pg_get_functiondef(p_function); v_new text := replace(v_old, p_from, p_to);
begin
  if v_new = v_old then raise exception 'nothing to change in %', p_function; end if;
  execute v_new;
end $$;

-- ------------------------------------------------------ since when an order is for everybody
create function public.order_is_wide(p_requested_at timestamptz) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_requested_at <= now() - make_interval(secs => public.setting_int('dispatch_widen_after_s'))
$$;

-- As before (20261227002500_automations.sql), plus: an offer keeps the others out only for that long.
create function public.order_open_to(p_requested_at timestamptz, p_offered_to uuid, p_offered_until timestamptz, p_courier uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_offered_until is null or p_offered_until <= now() or p_offered_to is not distinct from p_courier
      or public.order_is_wide(p_requested_at)
$$;

-- Where an order without a courier goes, in words that don't lead to the door: the zone, and how far from
-- the shop to the nearest half kilometre. Without the customer's point (it is on the shop) only the zone.
create function public.order_area(p_zone uuid, p_shop extensions.geography, p_dropoff extensions.geography) returns text
language sql stable security definer set search_path = '' as $$
  select z.name || case when extensions.st_dwithin(p_shop, p_dropoff, 1) then ''
           else ' · حوالي ' || trim_scale(greatest(0.5, round((extensions.st_distance(p_shop, p_dropoff) / 500)::numeric) / 2))::text || ' كم من المحل' end
    from public.zones z where z.id = p_zone
$$;

-- ------------------------------------------------------ who reads the row
-- The shop, the admin, and the courier who has it. Open orders come to couriers from courier_board() only.
create or replace function public.can_see_order(p_order uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.orders o
     where o.id = p_order
       and (o.shop_id = public.my_shop_id() or o.courier_id = auth.uid() or public.is_admin()))
$$;

-- The same columns as before. Open orders are for a courier on shift who paid today, as in accept_order;
-- dropoff_address of such an order is its area, and it has no note. Their own orders always come, in full.
create or replace function public.courier_board()
returns table (
  id uuid, status public.order_status, mine boolean,
  shop_name text, shop_address text, shop_phone text, shop_lat double precision, shop_lng double precision,
  dropoff_address text, dropoff_lat double precision, dropoff_lng double precision,
  delivery_fee_egp numeric, order_value_egp numeric, note text,
  customer_name text, customer_phone text,
  requested_at timestamptz, accepted_at timestamptz, picked_up_at timestamptz, distance_m double precision,
  needs_code boolean, has_receipt boolean, offer_until timestamptz
)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare v_courier public.couriers; v_open boolean;
begin
  select * into v_courier from public.couriers where id = auth.uid();
  if not found then
    raise exception 'not_a_courier_account' using errcode = '42501';
  end if;
  if v_courier.status <> 'approved' then
    return;
  end if;
  v_open := v_courier.is_available and public.courier_has_day_pass(v_courier.id);
  return query
    select o.id, o.status, o.courier_id is not distinct from v_courier.id,
           s.name, s.address_text, coalesce(s.phone, sp.phone),
           extensions.st_y(s.location::extensions.geometry), extensions.st_x(s.location::extensions.geometry),
           case when o.courier_id = v_courier.id then o.dropoff_address
                else public.order_area(o.zone_id, s.location, o.dropoff_location) end,
           case when o.courier_id = v_courier.id then extensions.st_y(o.dropoff_location::extensions.geometry) end,
           case when o.courier_id = v_courier.id then extensions.st_x(o.dropoff_location::extensions.geometry) end,
           o.delivery_fee_egp, o.order_value_egp,
           case when o.courier_id is distinct from v_courier.id then null
                when o.dropoff_rough
                then concat_ws(' — ', 'الدبوس على الخريطة تقريبي، اسأل العميل على المكان بالظبط.', nullif(o.note, ''))
                else o.note end,
           case when o.courier_id = v_courier.id then c.customer_name end,
           case when o.courier_id = v_courier.id then c.customer_phone end,
           o.requested_at, o.accepted_at, o.picked_up_at,
           extensions.st_distance(l.location, s.location),
           public.setting_int('delivery_code_required') = 1, o.receipt_at is not null,
           case when o.offered_to = v_courier.id and o.offered_until > now() and not public.order_is_wide(o.requested_at)
                then o.offered_until end
      from public.orders o
      join public.shops s on s.id = o.shop_id
      join public.profiles sp on sp.id = s.owner_id
      left join public.order_contacts c on c.order_id = o.id
      left join public.courier_locations l on l.courier_id = v_courier.id
     where (v_open and o.status = 'requested' and o.zone_id = v_courier.zone_id
            and public.order_open_to(o.requested_at, o.offered_to, o.offered_until, v_courier.id)
            and public.order_reaches(o.requested_at, s.location, l.location, l.updated_at))
        or (o.courier_id = v_courier.id and o.status in ('accepted', 'picked_up'))
     order by (o.courier_id = v_courier.id) desc nulls last, o.requested_at;
end $$;

-- ------------------------------------------------------ taking one
-- As before, plus: at most ten orders in hand, and only an order that reaches the courier, as on their board.
create or replace function public.accept_order(p_order uuid) returns public.orders
language plpgsql security definer set search_path = '' as $$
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
end $$;

-- ------------------------------------------------------ who hears about it
create or replace function public.dispatch_push_tokens(p_order uuid) returns text[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(t.token), '{}')
    from public.orders o
    join public.shops s on s.id = o.shop_id
    join public.couriers c on c.zone_id = o.zone_id and c.status = 'approved' and c.is_available
    join public.push_tokens t on t.user_id = c.id
    left join public.courier_locations l on l.courier_id = c.id
   where o.id = p_order and o.status = 'requested'
     and public.courier_has_day_pass(c.id)
     and public.order_open_to(o.requested_at, o.offered_to, o.offered_until, c.id)
     and public.order_reaches(o.requested_at, s.location, l.location, l.updated_at)
$$;

-- As before, but an offer that still runs no longer holds the order back. It ends here, and everyone around
-- hears except those who had it alone; an order that was already open rings only for those further away.
create or replace function public.widen_dispatch() returns integer
language plpgsql security definer set search_path = '' as $$
declare v record; v_tokens text[]; n integer := 0;
begin
  for v in
    select o.id, o.status, o.delivery_fee_egp, o.offered_until, o.offer_tried, s.name
      from public.orders o join public.shops s on s.id = o.shop_id
     where o.status = 'requested' and o.widened_at is null and public.order_is_wide(o.requested_at)
     order by o.requested_at
       for update of o skip locked
  loop
    n := n + 1;
    update public.orders set widened_at = now(), offered_to = null, offered_until = null where id = v.id;
    if v.offered_until is null then
      v_tokens := public.widened_push_tokens(v.id);
    else
      select coalesce(array_agg(t), '{}') into v_tokens
        from unnest(public.dispatch_push_tokens(v.id)) t
       where t not in (select token from public.push_tokens where user_id = any (v.offer_tried));
    end if;
    perform public.send_push(v_tokens, 'أوردر مستني طيار · ' || trim_scale(v.delivery_fee_egp)::text || ' جنيه', 'من ' || v.name,
      jsonb_build_object('order_id', v.id, 'status', v.status));
  end loop;
  return n;
end $$;

-- An offer that ends after the two minutes opens the order to everyone at once: nothing is left to widen.
select pg_temp.patch('public.advance_offers()',
  'update public.orders set offered_to = null, offered_until = null where id = v.id;',
  'update public.orders set offered_to = null, offered_until = null,
             widened_at = case when public.order_is_wide(requested_at) then coalesce(widened_at, now()) else widened_at end
       where id = v.id;');

select pg_temp.patch('public.tell_paid_courier()',
  'public.order_open_to(o.offered_to, o.offered_until, c.id)', 'public.order_open_to(o.requested_at, o.offered_to, o.offered_until, c.id)');
drop function public.order_open_to(uuid, timestamptz, uuid);

revoke execute on function public.order_is_wide(timestamptz), public.order_open_to(timestamptz, uuid, timestamptz, uuid),
  public.order_area(uuid, extensions.geography, extensions.geography)
from anon, authenticated, public;

-- Twice a minute instead of once, so that two minutes are not three. The same name replaces the job.
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    execute $c$ select cron.schedule('widen-dispatch', '30 seconds', 'select public.widen_dispatch()') $c$;
  end if;
end $$;
