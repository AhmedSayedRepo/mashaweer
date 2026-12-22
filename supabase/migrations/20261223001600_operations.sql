-- Running the network from the dashboard: how far an order travels and how long before it goes
-- further, the customer's delivery code, ratings, complaints and help, zones, and erasing an account.

-- ------------------------------------------------------ settings
insert into public.app_settings (key, value) values ('delivery_code_required', '0') on conflict (key) do nothing;

create function public.admin_save_settings(p_radius_m integer, p_wide_radius_m integer, p_widen_after_s integer, p_delivery_code boolean)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admin_only' using errcode = '42501'; end if;
  if (p_radius_m between 500 and 50000 and p_wide_radius_m between p_radius_m and 50000
      and p_widen_after_s between 30 and 3600 and p_delivery_code is not null) is not true then
    raise exception 'invalid_setting' using errcode = 'P0001';
  end if;
  update public.app_settings a set value = v.value, updated_at = now()
    from (values ('dispatch_radius_m', to_jsonb(p_radius_m)), ('dispatch_wide_radius_m', to_jsonb(p_wide_radius_m)),
                 ('dispatch_widen_after_s', to_jsonb(p_widen_after_s)),
                 ('delivery_code_required', to_jsonb(p_delivery_code::integer))) v (key, value)
   where a.key = v.key and a.value is distinct from v.value;
end $$;

-- ------------------------------------------------------ how far an order travels
-- Couriers of the zone near the shop hear about an order first. If nobody takes it, it goes to
-- those further away too, and the dashboard shows it to the admin as late.
alter table public.orders add column widened_at timestamptz;
grant select (widened_at) on public.orders to authenticated;
update public.orders set widened_at = now() where status <> 'requested';

-- A courier with no fresh position is counted as near: a phone without GPS must not lose them work.
create function public.order_reaches(
  p_requested_at timestamptz, p_shop extensions.geography, p_courier extensions.geography, p_seen_at timestamptz
) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_courier is null or p_seen_at < now() - interval '10 minutes'
      or extensions.st_dwithin(p_shop, p_courier, public.setting_int(
           case when p_requested_at <= now() - make_interval(secs => public.setting_int('dispatch_widen_after_s'))
                then 'dispatch_wide_radius_m' else 'dispatch_radius_m' end))
$$;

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
     and public.order_reaches(o.requested_at, s.location, l.location, l.updated_at)
$$;

-- Those the wider circle adds.
create function public.widened_push_tokens(p_order uuid) returns text[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(t.token), '{}')
    from public.orders o
    join public.shops s on s.id = o.shop_id
    join public.couriers c on c.zone_id = o.zone_id and c.status = 'approved' and c.is_available
    join public.push_tokens t on t.user_id = c.id
    join public.courier_locations l on l.courier_id = c.id and l.updated_at >= now() - interval '10 minutes'
   where o.id = p_order and o.status = 'requested'
     and public.courier_has_day_pass(c.id)
     and extensions.st_dwithin(s.location, l.location, public.setting_int('dispatch_wide_radius_m'))
     and not extensions.st_dwithin(s.location, l.location, public.setting_int('dispatch_radius_m'))
$$;

-- Runs every minute (below). Returns how many orders went further.
create function public.widen_dispatch() returns integer
language plpgsql security definer set search_path = '' as $$
declare v record; n integer := 0;
begin
  for v in
    update public.orders o set widened_at = now()
      from public.shops s
     where s.id = o.shop_id and o.status = 'requested' and o.widened_at is null
       and o.requested_at <= now() - make_interval(secs => public.setting_int('dispatch_widen_after_s'))
    returning o.id, o.status, o.delivery_fee_egp, s.name
  loop
    n := n + 1;
    perform public.send_push(public.widened_push_tokens(v.id), 'أوردر مستني طيار',
      v.name || ' · ' || v.delivery_fee_egp::text || ' جنيه', jsonb_build_object('order_id', v.id, 'status', v.status));
  end loop;
  return n;
end $$;

-- Where pg_cron is missing (local tests), the apps still widen on their own: courier_board does it by time.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron with schema pg_catalog;
    execute $c$ select cron.schedule('widen-dispatch', '* * * * *', 'select public.widen_dispatch()') $c$;
    execute $c$ select cron.schedule('clean-cron-history', '17 1 * * *', 'delete from cron.job_run_details where end_time < now() - interval ''2 days''') $c$;
  end if;
end $$;

-- ------------------------------------------------------ delivery code
-- The customer has four digits on their tracking page and gives them to the courier at the door.
-- Kept out of orders and order_contacts, which the courier can read.
create table public.order_codes (
  order_id uuid primary key references public.orders (id) on delete cascade,
  code text not null default lpad((('x' || left(gen_random_uuid()::text, 8))::bit(32)::bigint % 10000)::text, 4, '0'),
  wrong_tries smallint not null default 0
);
revoke all on public.order_codes from anon, authenticated;
alter table public.order_codes enable row level security;
insert into public.order_codes (order_id) select id from public.orders where status in ('requested', 'accepted', 'picked_up');

create function public.add_order_code() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.order_codes (order_id) values (new.id);
  return null;
end $$;
create trigger orders_add_code after insert on public.orders for each row execute function public.add_order_code();

create function public.shown_delivery_code(p_order uuid, p_status public.order_status) returns text
language sql stable security definer set search_path = '' as $$
  select code from public.order_codes
   where order_id = p_order and p_status in ('requested', 'accepted', 'picked_up')
     and public.setting_int('delivery_code_required') = 1
$$;

create or replace function public.advance_order(p_order uuid, p_status public.order_status) returns public.orders
language plpgsql security definer set search_path = '' as $$
declare v_order public.orders;
begin
  if p_status = 'delivered' and public.setting_int('delivery_code_required') = 1 then
    raise exception 'delivery_code_required' using errcode = 'P0001';
  end if;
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

-- 'ok', 'wrong' or 'locked' (five wrong codes: from there only the admin closes the order). A wrong
-- code is returned, not raised, because raising would undo the count.
create function public.deliver_order(p_order uuid, p_code text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_status public.order_status;
  v_code public.order_codes;
begin
  select status into v_status from public.orders where id = p_order and courier_id = auth.uid() for update;
  if not found then raise exception 'order_not_found' using errcode = 'P0002'; end if;
  if v_status <> 'picked_up' then raise exception 'invalid_status_transition' using errcode = 'P0001'; end if;

  if public.setting_int('delivery_code_required') = 1 then
    select * into v_code from public.order_codes where order_id = p_order;
    if v_code.wrong_tries >= 5 then return 'locked'; end if;
    if v_code.code is distinct from trim(p_code) then
      update public.order_codes set wrong_tries = wrong_tries + 1 where order_id = p_order;
      return case when v_code.wrong_tries >= 4 then 'locked' else 'wrong' end;
    end if;
  end if;
  update public.orders set status = 'delivered', delivered_at = now() where id = p_order;
  return 'ok';
end $$;

-- ------------------------------------------------------ ratings
create table public.courier_ratings (
  order_id uuid primary key references public.orders (id) on delete cascade,
  courier_id uuid not null references public.couriers (id),
  shop_id uuid not null references public.shops (id),
  stars smallint not null check (stars between 1 and 5),
  comment text not null default '' check (length(comment) <= 500),
  created_at timestamptz not null default now()
);
create index courier_ratings_courier_idx on public.courier_ratings (courier_id, created_at desc);
revoke all on public.courier_ratings from anon, authenticated;
grant select on public.courier_ratings to authenticated;
alter table public.courier_ratings enable row level security;
-- The courier reads only the average, from my_courier_rating().
create policy courier_ratings_shop_or_admin on public.courier_ratings for select to authenticated
  using ((select public.is_admin()) or exists (select 1 from public.shops s where s.id = shop_id and s.owner_id = auth.uid()));

create function public.rate_courier(p_order uuid, p_stars integer, p_comment text default '') returns void
language plpgsql security definer set search_path = '' as $$
declare v_order public.orders;
begin
  select o.* into v_order from public.orders o join public.shops s on s.id = o.shop_id
   where o.id = p_order and s.owner_id = auth.uid();
  if not found then raise exception 'order_not_found' using errcode = 'P0002'; end if;
  if v_order.status <> 'delivered' then raise exception 'order_not_delivered' using errcode = 'P0001'; end if;
  if (p_stars between 1 and 5) is not true then raise exception 'invalid_rating' using errcode = 'P0001'; end if;
  insert into public.courier_ratings (order_id, courier_id, shop_id, stars, comment)
  values (p_order, v_order.courier_id, v_order.shop_id, p_stars, left(trim(coalesce(p_comment, '')), 500))
  on conflict (order_id) do update set stars = excluded.stars, comment = excluded.comment;
end $$;

create function public.my_courier_rating() returns table (average numeric, ratings integer)
language sql stable security definer set search_path = '' as $$
  select round(avg(stars), 1), count(*)::integer from public.courier_ratings where courier_id = auth.uid()
$$;

create function public.admin_courier_ratings() returns table (courier_id uuid, average numeric, ratings integer)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admin_only' using errcode = '42501'; end if;
  return query select r.courier_id, round(avg(r.stars), 1), count(*)::integer from public.courier_ratings r group by r.courier_id;
end $$;

-- ------------------------------------------------------ the shop's months
-- The app lists only the latest orders, so the months are added up here. By the Cairo month the order ended.
create function public.shop_month_summary()
returns table (month date, delivered integer, cancelled integer, fees_egp numeric, collected_egp numeric)
language sql stable security definer set search_path = '' as $$
  select date_trunc('month', coalesce(o.delivered_at, o.cancelled_at) at time zone 'Africa/Cairo')::date,
         count(*) filter (where o.status = 'delivered')::integer,
         count(*) filter (where o.status = 'cancelled')::integer,
         coalesce(sum(o.delivery_fee_egp) filter (where o.status = 'delivered'), 0),
         coalesce(sum(o.order_value_egp) filter (where o.status = 'delivered'), 0)
    from public.orders o join public.shops s on s.id = o.shop_id
   where s.owner_id = auth.uid() and o.status in ('delivered', 'cancelled')
   group by 1 order by 1 desc limit 12
$$;

-- ------------------------------------------------------ complaints and help
create table public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('complaint', 'payment', 'app', 'delete_account', 'other')),
  body text not null check (length(body) between 1 and 2000),
  order_id uuid references public.orders (id) on delete set null,
  status text not null default 'open' check (status in ('open', 'closed')),
  reply text check (length(reply) <= 2000),
  replied_at timestamptz,
  created_at timestamptz not null default now()
);
create index support_tickets_user_idx on public.support_tickets (user_id, created_at desc);
create index support_tickets_open_idx on public.support_tickets (created_at) where status = 'open';
revoke all on public.support_tickets from anon, authenticated;
grant select on public.support_tickets to authenticated;
alter table public.support_tickets enable row level security;
create policy support_tickets_own_or_admin on public.support_tickets for select to authenticated
  using (user_id = auth.uid() or (select public.is_admin()));
create trigger support_tickets_admin_log after update on public.support_tickets
  for each row execute function public.log_admin_action('status', 'replied_at');

create function public.open_ticket(p_kind text, p_body text, p_order uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_body text := left(trim(coalesce(p_body, '')), 2000);
begin
  -- Locked so two sends at once cannot pass the limit.
  perform 1 from public.profiles where id = auth.uid() for update;
  if not found then raise exception 'not_signed_in' using errcode = '42501'; end if;
  if v_body = '' then raise exception 'ticket_empty' using errcode = 'P0001'; end if;
  if p_kind is null or p_kind not in ('complaint', 'payment', 'app', 'delete_account', 'other') then
    raise exception 'invalid_ticket' using errcode = 'P0001';
  end if;
  if (select count(*) from public.support_tickets where user_id = auth.uid() and status = 'open') >= 5 then
    raise exception 'too_many_tickets' using errcode = 'P0001';
  end if;
  if p_order is not null and not exists (
       select 1 from public.orders o join public.shops s on s.id = o.shop_id
        where o.id = p_order and (s.owner_id = auth.uid() or o.courier_id = auth.uid())) then
    raise exception 'order_not_found' using errcode = 'P0002';
  end if;
  insert into public.support_tickets (user_id, kind, body, order_id) values (auth.uid(), p_kind, v_body, p_order) returning id into v_id;
  return v_id;
end $$;

create function public.admin_answer_ticket(p_ticket uuid, p_reply text, p_close boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v_user uuid; v_reply text := nullif(left(trim(coalesce(p_reply, '')), 2000), '');
begin
  if not public.is_admin() then raise exception 'admin_only' using errcode = '42501'; end if;
  if v_reply is null and p_close is not true then raise exception 'ticket_empty' using errcode = 'P0001'; end if;
  update public.support_tickets
     set reply = coalesce(v_reply, reply), replied_at = case when v_reply is null then replied_at else now() end,
         status = case when p_close then 'closed' else status end
   where id = p_ticket
  returning user_id into v_user;
  if not found then raise exception 'ticket_not_found' using errcode = 'P0002'; end if;
  if v_reply is not null then
    perform public.send_push(public.user_push_tokens(v_user), 'الإدارة ردّت عليك', left(v_reply, 120), '{}'::jsonb);
  end if;
end $$;

-- ------------------------------------------------------ zones
create function public.admin_zones()
returns table (id uuid, name text, is_active boolean, boundary jsonb, shops integer, couriers integer, shops_outside integer)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admin_only' using errcode = '42501'; end if;
  return query
    select z.id, z.name, z.is_active, extensions.st_asgeojson(z.boundary)::jsonb,
           (select count(*)::integer from public.shops s where s.zone_id = z.id),
           (select count(*)::integer from public.couriers c where c.zone_id = z.id),
           (select count(*)::integer from public.shops s where s.zone_id = z.id and z.boundary is not null
              and not extensions.st_intersects(z.boundary, s.location))
      from public.zones z order by z.created_at;
end $$;

-- A new zone when p_zone is null. The border is a GeoJSON polygon, or null for none.
create function public.admin_save_zone(p_zone uuid, p_name text, p_active boolean, p_boundary jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_name text := trim(coalesce(p_name, '')); v_shape extensions.geometry;
begin
  if not public.is_admin() then raise exception 'admin_only' using errcode = '42501'; end if;
  if length(v_name) not between 2 and 60 or p_active is null then raise exception 'invalid_zone' using errcode = 'P0001'; end if;
  if p_boundary is not null and jsonb_typeof(p_boundary) <> 'null' then
    begin
      v_shape := extensions.st_multi(extensions.st_setsrid(extensions.st_geomfromgeojson(p_boundary::text), 4326));
    exception when others then
      raise exception 'invalid_boundary' using errcode = 'P0001';
    end;
    if extensions.geometrytype(v_shape) <> 'MULTIPOLYGON' or not extensions.st_isvalid(v_shape) or extensions.st_npoints(v_shape) > 500 then
      raise exception 'invalid_boundary' using errcode = 'P0001';
    end if;
  end if;
  begin
    if p_zone is null then
      insert into public.zones (name, is_active, boundary) values (v_name, p_active, v_shape::extensions.geography) returning zones.id into v_id;
    else
      update public.zones z set name = v_name, is_active = p_active, boundary = v_shape::extensions.geography where z.id = p_zone returning z.id into v_id;
      if not found then raise exception 'zone_not_found' using errcode = 'P0002'; end if;
    end if;
  exception when unique_violation then
    raise exception 'zone_exists' using errcode = 'P0001';
  end;
  return v_id;
end $$;
create trigger zones_admin_log after insert or update or delete on public.zones
  for each row execute function public.log_admin_action('name', 'is_active');

-- ------------------------------------------------------ erasing an account
-- Asked for by its owner (Google Play requires a way). Removes who they are and their customers,
-- and keeps the orders and payments as numbers. The dashboard deletes the courier's photos first.
create policy courier_docs_admin_delete on storage.objects for delete to authenticated
  using (bucket_id = 'courier-docs' and (select public.is_admin()));

create function public.admin_erase_user(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_shop uuid;
begin
  if not public.is_admin() then raise exception 'admin_only' using errcode = '42501'; end if;
  if not exists (select 1 from public.profiles where id = p_user) then raise exception 'user_not_found' using errcode = 'P0002'; end if;
  if exists (select 1 from public.profiles where id = p_user and role = 'admin') then
    raise exception 'cannot_change_admin' using errcode = 'P0001';
  end if;
  select id into v_shop from public.shops where owner_id = p_user;
  -- Suspended first, so no new order can start while the rest is removed.
  update public.shops set status = 'suspended' where id = v_shop;
  update public.couriers set status = 'suspended', is_available = false where id = p_user;
  if exists (select 1 from public.orders where (shop_id = v_shop or courier_id = p_user) and status in ('requested', 'accepted', 'picked_up')) then
    raise exception 'account_has_open_orders' using errcode = 'P0001';
  end if;

  update public.profiles set full_name = 'حساب ممسوح', phone = null where id = p_user;
  update public.shops
     set name = 'محل ممسوح', phone = null, address_text = '',
         location = extensions.st_snaptogrid(location::extensions.geometry, 0.01)::extensions.geography
   where id = v_shop;
  delete from public.shop_customers where shop_id = v_shop;
  delete from public.outbound_messages m using public.orders o where o.id = m.order_id and o.shop_id = v_shop;
  delete from public.order_contacts c using public.orders o where o.id = c.order_id and o.shop_id = v_shop;
  update public.orders
     set dropoff_address = 'ممسوح', note = '',
         dropoff_location = extensions.st_snaptogrid(dropoff_location::extensions.geometry, 0.01)::extensions.geography
   where shop_id = v_shop;
  update public.couriers set plate_number = '', national_id_path = null, license_path = null where id = p_user;
  delete from public.location_pings where courier_id = p_user;
  delete from public.courier_locations where courier_id = p_user;
  delete from public.push_tokens where user_id = p_user;
  delete from public.app_logs where user_id = p_user;
  -- The admin log keeps what was done, without the old names.
  update public.admin_actions set details = details - 'name' - 'plate_number' where target_id in (p_user::text, v_shop::text);
  update public.support_tickets set body = 'ممسوح', reply = null, status = 'closed' where user_id = p_user;

  -- The sign-in itself. The row stays, because orders point to it, but nothing can sign in to it.
  update auth.users set phone = null, email = null, raw_user_meta_data = '{}'::jsonb where id = p_user;
  if to_regclass('auth.identities') is not null then execute 'delete from auth.identities where user_id = $1' using p_user; end if;
  if to_regclass('auth.sessions') is not null then execute 'delete from auth.sessions where user_id = $1' using p_user; end if;
end $$;

-- ------------------------------------------------------ boards
-- As before, plus: how far an order travels, and whether a code is needed.
drop function public.courier_board();
create function public.courier_board()
returns table (
  id uuid, status public.order_status, mine boolean,
  shop_name text, shop_address text, shop_phone text, shop_lat double precision, shop_lng double precision,
  dropoff_address text, dropoff_lat double precision, dropoff_lng double precision,
  delivery_fee_egp numeric, order_value_egp numeric, note text,
  customer_name text, customer_phone text,
  requested_at timestamptz, accepted_at timestamptz, picked_up_at timestamptz, distance_m double precision,
  needs_code boolean
)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare v_courier public.couriers;
begin
  select * into v_courier from public.couriers where id = auth.uid();
  if not found then
    raise exception 'not_a_courier_account' using errcode = '42501';
  end if;
  if v_courier.status <> 'approved' then
    return;
  end if;
  return query
    select o.id, o.status, o.courier_id is not distinct from v_courier.id,
           s.name, s.address_text, coalesce(s.phone, sp.phone),
           extensions.st_y(s.location::extensions.geometry), extensions.st_x(s.location::extensions.geometry),
           o.dropoff_address,
           extensions.st_y(o.dropoff_location::extensions.geometry), extensions.st_x(o.dropoff_location::extensions.geometry),
           o.delivery_fee_egp, o.order_value_egp, o.note,
           case when o.courier_id = v_courier.id then c.customer_name end,
           case when o.courier_id = v_courier.id then c.customer_phone end,
           o.requested_at, o.accepted_at, o.picked_up_at,
           extensions.st_distance(l.location, s.location),
           public.setting_int('delivery_code_required') = 1
      from public.orders o
      join public.shops s on s.id = o.shop_id
      join public.profiles sp on sp.id = s.owner_id
      left join public.order_contacts c on c.order_id = o.id
      left join public.courier_locations l on l.courier_id = v_courier.id
     where (o.status = 'requested' and o.zone_id = v_courier.zone_id
            and public.order_reaches(o.requested_at, s.location, l.location, l.updated_at))
        or (o.courier_id = v_courier.id and o.status in ('accepted', 'picked_up'))
     order by (o.courier_id = v_courier.id) desc nulls last, o.requested_at;
end $$;

-- As before, plus the shop's rating and the customer's code.
drop function public.shop_board(integer);
create function public.shop_board(p_limit integer default 50)
returns table (
  id uuid, status public.order_status,
  dropoff_address text, delivery_fee_egp numeric, order_value_egp numeric, note text,
  customer_name text, customer_phone text,
  courier_name text, courier_phone text, courier_plate text,
  courier_lat double precision, courier_lng double precision, courier_seen_at timestamptz,
  requested_at timestamptz, accepted_at timestamptz, picked_up_at timestamptz,
  delivered_at timestamptz, cancelled_at timestamptz,
  my_rating smallint, delivery_code text
)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare v_shop uuid;
begin
  select s.id into v_shop from public.shops s where s.owner_id = auth.uid();
  if not found then
    raise exception 'not_a_shop_account' using errcode = '42501';
  end if;
  return query
    select o.id, o.status, o.dropoff_address, o.delivery_fee_egp, o.order_value_egp, o.note,
           c.customer_name, c.customer_phone,
           cp.full_name, cp.phone, cr.plate_number,
           case when o.status in ('accepted', 'picked_up') then extensions.st_y(l.location::extensions.geometry) end,
           case when o.status in ('accepted', 'picked_up') then extensions.st_x(l.location::extensions.geometry) end,
           case when o.status in ('accepted', 'picked_up') then l.updated_at end,
           o.requested_at, o.accepted_at, o.picked_up_at, o.delivered_at, o.cancelled_at,
           r.stars, public.shown_delivery_code(o.id, o.status)
      from public.orders o
      left join public.order_contacts c on c.order_id = o.id
      left join public.couriers cr on cr.id = o.courier_id
      left join public.profiles cp on cp.id = o.courier_id
      left join public.courier_locations l on l.courier_id = o.courier_id
      left join public.courier_ratings r on r.order_id = o.id
     where o.shop_id = v_shop
     order by o.requested_at desc
     limit greatest(1, least(coalesce(p_limit, 50), 200));
end $$;

-- As before, plus the code.
drop function public.public_order_track(text);
create function public.public_order_track(p_token text)
returns table (
  status public.order_status, shop_name text, shop_phone text,
  shop_lat double precision, shop_lng double precision,
  dropoff_lat double precision, dropoff_lng double precision,
  courier_name text, courier_lat double precision, courier_lng double precision, courier_seen_at timestamptz,
  requested_at timestamptz, accepted_at timestamptz, picked_up_at timestamptz,
  delivered_at timestamptz, cancelled_at timestamptz,
  delivery_code text
)
language sql stable security definer set search_path = '' as $$
  select o.status, s.name, coalesce(s.phone, sp.phone),
         extensions.st_y(s.location::extensions.geometry), extensions.st_x(s.location::extensions.geometry),
         extensions.st_y(o.dropoff_location::extensions.geometry), extensions.st_x(o.dropoff_location::extensions.geometry),
         split_part(nullif(trim(cp.full_name), ''), ' ', 1),
         case when o.status in ('accepted', 'picked_up') then extensions.st_y(l.location::extensions.geometry) end,
         case when o.status in ('accepted', 'picked_up') then extensions.st_x(l.location::extensions.geometry) end,
         case when o.status in ('accepted', 'picked_up') then l.updated_at end,
         o.requested_at, o.accepted_at, o.picked_up_at, o.delivered_at, o.cancelled_at,
         public.shown_delivery_code(o.id, o.status)
    from public.orders o
    join public.shops s on s.id = o.shop_id
    join public.profiles sp on sp.id = s.owner_id
    left join public.profiles cp on cp.id = o.courier_id
    left join public.courier_locations l on l.courier_id = o.courier_id
   where length(p_token) = 32 and o.track_token = p_token
     and coalesce(o.delivered_at, o.cancelled_at, now()) > now() - interval '1 day'
$$;

-- ------------------------------------------------------ privileges
revoke execute on function
  public.order_reaches(timestamptz, extensions.geography, extensions.geography, timestamptz),
  public.widened_push_tokens(uuid),
  public.widen_dispatch(),
  public.add_order_code(),
  public.shown_delivery_code(uuid, public.order_status)
from anon, authenticated, public;
revoke execute on function
  public.admin_save_settings(integer, integer, integer, boolean),
  public.deliver_order(uuid, text),
  public.rate_courier(uuid, integer, text),
  public.my_courier_rating(),
  public.admin_courier_ratings(),
  public.shop_month_summary(),
  public.open_ticket(text, text, uuid),
  public.admin_answer_ticket(uuid, text, boolean),
  public.admin_zones(),
  public.admin_save_zone(uuid, text, boolean, jsonb),
  public.admin_erase_user(uuid),
  public.courier_board(),
  public.shop_board(integer)
from anon, public;
grant execute on function
  public.admin_save_settings(integer, integer, integer, boolean),
  public.deliver_order(uuid, text),
  public.rate_courier(uuid, integer, text),
  public.my_courier_rating(),
  public.admin_courier_ratings(),
  public.shop_month_summary(),
  public.open_ticket(text, text, uuid),
  public.admin_answer_ticket(uuid, text, boolean),
  public.admin_zones(),
  public.admin_save_zone(uuid, text, boolean, jsonb),
  public.admin_erase_user(uuid),
  public.courier_board(),
  public.shop_board(integer)
to authenticated;
revoke execute on function public.public_order_track(text) from public;
grant execute on function public.public_order_track(text) to anon, authenticated;
