-- Phase 1: courier names, on-shift accepting, push tokens and notifications, live boards
-- for the shop and courier apps, and the admin fix for an account created with the wrong type.

-- ------------------------------------------------------------ courier name
drop function public.register_courier(text, uuid);
create function public.register_courier(p_plate text, p_zone uuid, p_full_name text default null)
returns public.couriers
language plpgsql security definer set search_path = '' as $$
declare v_courier public.couriers;
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and role = 'courier') then
    raise exception 'not_a_courier_account' using errcode = '42501';
  end if;
  if nullif(trim(coalesce(p_full_name, '')), '') is not null then
    update public.profiles set full_name = trim(p_full_name) where id = auth.uid();
  end if;
  insert into public.couriers (id, plate_number, zone_id)
  values (auth.uid(), coalesce(p_plate, ''), p_zone)
  returning * into v_courier;
  return v_courier;
end $$;
revoke execute on function public.register_courier(text, uuid, text) from anon, public;
grant execute on function public.register_courier(text, uuid, text) to authenticated;

-- ------------------------------------------------- accepting needs a shift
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
  return v_order;
end $$;

-- -------------------------------------------- request a courier (shop app)
-- Like create_order, but the drop-off point is optional: without one the order is pinned to
-- the shop until the map picker arrives (phase 2), and the courier relies on the address.
create function public.request_courier(
  p_dropoff_address text, p_customer_phone text, p_delivery_fee numeric,
  p_order_value numeric default 0, p_customer_name text default '', p_note text default '',
  p_dropoff_lat double precision default null, p_dropoff_lng double precision default null
) returns public.orders
language plpgsql security definer set search_path = '' as $$
declare v_lng double precision; v_lat double precision;
begin
  if p_dropoff_lat is not null and p_dropoff_lng is not null then
    v_lng := p_dropoff_lng; v_lat := p_dropoff_lat;
  else
    select extensions.st_x(location::extensions.geometry), extensions.st_y(location::extensions.geometry)
      into v_lng, v_lat
      from public.shops where owner_id = auth.uid();
    if not found then
      raise exception 'not_a_shop_account' using errcode = '42501';
    end if;
  end if;
  return public.create_order(v_lng, v_lat, p_dropoff_address, p_customer_phone, p_delivery_fee,
                             p_order_value, p_customer_name, p_note);
end $$;
revoke execute on function public.request_courier(text, text, numeric, numeric, text, text, double precision, double precision) from anon, public;
grant execute on function public.request_courier(text, text, numeric, numeric, text, text, double precision, double precision) to authenticated;

-- ---------------------------------------------------------- live boards
-- What the courier app shows: open orders in the courier's zone (no customer details), and
-- the courier's own orders in progress (with customer details).
create function public.courier_board()
returns table (
  id uuid, status public.order_status, mine boolean,
  shop_name text, shop_address text, shop_phone text, shop_lat double precision, shop_lng double precision,
  dropoff_address text, dropoff_lat double precision, dropoff_lng double precision,
  delivery_fee_egp numeric, order_value_egp numeric, note text,
  customer_name text, customer_phone text,
  requested_at timestamptz, accepted_at timestamptz, picked_up_at timestamptz, distance_m double precision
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
           extensions.st_distance(l.location, s.location)
      from public.orders o
      join public.shops s on s.id = o.shop_id
      join public.profiles sp on sp.id = s.owner_id
      left join public.order_contacts c on c.order_id = o.id
      left join public.courier_locations l on l.courier_id = v_courier.id
     where (o.status = 'requested' and o.zone_id = v_courier.zone_id)
        or (o.courier_id = v_courier.id and o.status in ('accepted', 'picked_up'))
     order by (o.courier_id = v_courier.id) desc nulls last, o.requested_at;
end $$;

-- What the shop app shows: its recent orders with the courier and their last position.
create function public.shop_board(p_limit integer default 50)
returns table (
  id uuid, status public.order_status,
  dropoff_address text, delivery_fee_egp numeric, order_value_egp numeric, note text,
  customer_name text, customer_phone text,
  courier_name text, courier_phone text, courier_plate text,
  courier_lat double precision, courier_lng double precision, courier_seen_at timestamptz,
  requested_at timestamptz, accepted_at timestamptz, picked_up_at timestamptz,
  delivered_at timestamptz, cancelled_at timestamptz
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
           o.requested_at, o.accepted_at, o.picked_up_at, o.delivered_at, o.cancelled_at
      from public.orders o
      left join public.order_contacts c on c.order_id = o.id
      left join public.couriers cr on cr.id = o.courier_id
      left join public.profiles cp on cp.id = o.courier_id
      left join public.courier_locations l on l.courier_id = o.courier_id
     where o.shop_id = v_shop
     order by o.requested_at desc
     limit greatest(1, least(coalesce(p_limit, 50), 200));
end $$;

revoke execute on function public.courier_board() from anon, public;
revoke execute on function public.shop_board(integer) from anon, public;
grant execute on function public.courier_board() to authenticated;
grant execute on function public.shop_board(integer) to authenticated;

-- ----------------------------------------------------------- push tokens
create table public.push_tokens (
  token text primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  updated_at timestamptz not null default now()
);
create index push_tokens_user_idx on public.push_tokens (user_id);
revoke all on public.push_tokens from anon, authenticated;
alter table public.push_tokens enable row level security;

create function public.register_push_token(p_token text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'not_signed_in' using errcode = '42501';
  end if;
  if p_token is null or p_token !~ '^Expo(nent)?PushToken\[[^\]]+\]$' then
    raise exception 'invalid_push_token' using errcode = '22023';
  end if;
  insert into public.push_tokens (token, user_id) values (p_token, auth.uid())
  on conflict (token) do update set user_id = excluded.user_id, updated_at = now();
end $$;

create function public.unregister_push_token(p_token text) returns void
language sql security definer set search_path = '' as $$
  delete from public.push_tokens where token = p_token and user_id = auth.uid()
$$;

revoke execute on function public.register_push_token(text) from anon, public;
revoke execute on function public.unregister_push_token(text) from anon, public;
grant execute on function public.register_push_token(text) to authenticated;
grant execute on function public.unregister_push_token(text) to authenticated;

-- ------------------------------------------------------ notifications
-- Sent with pg_net straight to the Expo push service. Where pg_net is missing (local tests)
-- or the call fails, the order still goes through: apps also get changes over Realtime.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_net') then
    create extension if not exists pg_net;
  end if;
end $$;

create function public.send_push(p_tokens text[], p_title text, p_body text, p_data jsonb)
returns void
language plpgsql security definer set search_path = '' as $$
declare v_messages jsonb;
begin
  if coalesce(array_length(p_tokens, 1), 0) = 0 then return; end if;
  if not exists (select 1 from pg_catalog.pg_extension where extname = 'pg_net') then return; end if;
  select jsonb_agg(jsonb_build_object(
           'to', t, 'title', p_title, 'body', p_body, 'data', p_data,
           'sound', 'default', 'priority', 'high', 'channelId', 'orders'))
    into v_messages
    from unnest(p_tokens) t;
  execute 'select net.http_post(url := $1, body := $2, headers := $3)'
    using 'https://exp.host/--/api/v2/push/send', v_messages,
          '{"Content-Type": "application/json", "Accept": "application/json"}'::jsonb;
exception when others then
  raise warning 'send_push failed: %', sqlerrm;
end $$;

-- Couriers who should hear about a new order: on shift, approved, paid today, same zone.
create function public.dispatch_push_tokens(p_order uuid) returns text[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(t.token), '{}')
    from public.orders o
    join public.couriers c on c.zone_id = o.zone_id and c.status = 'approved' and c.is_available
    join public.push_tokens t on t.user_id = c.id
   where o.id = p_order and o.status = 'requested'
     and public.courier_has_day_pass(c.id)
$$;

create function public.notify_order_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_shop public.shops;
  v_courier_name text;
  v_shop_tokens text[];
  v_data jsonb := jsonb_build_object('order_id', new.id, 'status', new.status);
begin
  select * into v_shop from public.shops where id = new.shop_id;
  select coalesce(array_agg(token), '{}') into v_shop_tokens
    from public.push_tokens where user_id = v_shop.owner_id;
  select nullif(full_name, '') into v_courier_name from public.profiles where id = new.courier_id;

  if tg_op = 'INSERT' then
    perform public.send_push(public.dispatch_push_tokens(new.id), 'أوردر جديد',
      v_shop.name || ' · ' || new.delivery_fee_egp::text || ' جنيه', v_data);
  elsif new.status = 'accepted' then
    perform public.send_push(v_shop_tokens, 'طيار قبل الأوردر',
      coalesce(v_courier_name, 'الطيار') || ' جاي يستلم.', v_data);
  elsif new.status = 'picked_up' then
    perform public.send_push(v_shop_tokens, 'الأوردر خرج',
      coalesce(v_courier_name, 'الطيار') || ' استلم الأوردر وفي الطريق.', v_data);
  elsif new.status = 'delivered' then
    perform public.send_push(v_shop_tokens, 'اتسلّم',
      'الأوردر وصل للعميل.', v_data);
  elsif new.status = 'cancelled' and new.courier_id is not null then
    perform public.send_push(
      (select coalesce(array_agg(token), '{}') from public.push_tokens where user_id = new.courier_id),
      'الأوردر اتلغى', v_shop.name || ' لغى الأوردر.', v_data);
  end if;
  return new;
end $$;

create trigger orders_notify
  after insert or update of status on public.orders
  for each row execute function public.notify_order_change();

revoke execute on function public.send_push(text[], text, text, jsonb) from anon, authenticated, public;
revoke execute on function public.dispatch_push_tokens(uuid) from anon, authenticated, public;
revoke execute on function public.notify_order_change() from anon, authenticated, public;

-- ------------------------------------------------------------- realtime
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.orders, public.courier_locations;
  end if;
end $$;

-- ---------------------------------------------------------------- admin
-- Fixes an account whose first login happened in the wrong app. Only while the account has
-- no shop or courier record of the old type, so nothing is orphaned.
create function public.admin_set_user_role(p_user uuid, p_role public.user_role) returns public.profiles
language plpgsql security definer set search_path = '' as $$
declare v_profile public.profiles;
begin
  if not public.is_admin() then raise exception 'admin_only' using errcode = '42501'; end if;
  select * into v_profile from public.profiles where id = p_user;
  if not found then raise exception 'user_not_found' using errcode = 'P0002'; end if;
  if p_role = 'admin' or v_profile.role = 'admin' then
    raise exception 'cannot_change_admin' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.shops where owner_id = p_user)
     or exists (select 1 from public.couriers where id = p_user) then
    raise exception 'account_has_records' using errcode = 'P0001';
  end if;
  update public.profiles set role = p_role where id = p_user returning * into v_profile;
  return v_profile;
end $$;
revoke execute on function public.admin_set_user_role(uuid, public.user_role) from anon, public;
grant execute on function public.admin_set_user_role(uuid, public.user_role) to authenticated;
