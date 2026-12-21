-- Orders, private customer contact, status history, and the shop-side functions.

create type public.order_status as enum ('requested', 'accepted', 'picked_up', 'delivered', 'cancelled');

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops (id),
  courier_id uuid references public.couriers (id),
  zone_id uuid not null references public.zones (id),
  dropoff_location extensions.geography(point, 4326) not null,
  dropoff_address text not null check (length(trim(dropoff_address)) > 0),
  order_value_egp numeric(10,2) not null default 0 check (order_value_egp >= 0),
  delivery_fee_egp numeric(10,2) not null check (delivery_fee_egp >= 0),
  note text not null default '',
  status public.order_status not null default 'requested',
  requested_at timestamptz not null default now(),
  accepted_at timestamptz,
  picked_up_at timestamptz,
  delivered_at timestamptz,
  cancelled_at timestamptz
);
create index orders_shop_idx on public.orders (shop_id, requested_at desc);
create index orders_courier_idx on public.orders (courier_id, requested_at desc);
create index orders_open_idx on public.orders (zone_id) where status = 'requested';

-- Kept apart from orders so couriers only ever see it while carrying the order.
create table public.order_contacts (
  order_id uuid primary key references public.orders (id) on delete cascade,
  customer_phone text not null check (length(trim(customer_phone)) > 0),
  customer_name text not null default ''
);

create table public.order_events (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders (id) on delete cascade,
  status public.order_status not null,
  actor_id uuid references public.profiles (id),
  created_at timestamptz not null default now()
);
create index order_events_order_idx on public.order_events (order_id, created_at);

create function public.log_order_event() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    insert into public.order_events (order_id, status, actor_id)
    values (new.id, new.status, auth.uid());
  end if;
  return new;
end $$;

create trigger orders_log_event
  after insert or update of status on public.orders
  for each row execute function public.log_order_event();

-- Courier helpers used by RLS (security definer avoids recursive policy checks).
create function public.my_courier_zone() returns uuid
language sql stable security definer set search_path = '' as $$
  select zone_id from public.couriers where id = auth.uid() and status = 'approved'
$$;

create function public.can_see_order(p_order uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.orders o
    left join public.shops s on s.id = o.shop_id
    where o.id = p_order and (
      s.owner_id = auth.uid()
      or o.courier_id = auth.uid()
      or (o.status = 'requested' and o.zone_id = public.my_courier_zone())
      or public.is_admin()
    )
  )
$$;

-- --------------------------------------------------------- create_order
create function public.create_order(
  p_dropoff_lng double precision, p_dropoff_lat double precision, p_dropoff_address text,
  p_customer_phone text, p_delivery_fee numeric,
  p_order_value numeric default 0, p_customer_name text default '', p_note text default ''
) returns public.orders
language plpgsql security definer set search_path = '' as $$
declare
  v_shop public.shops;
  v_order public.orders;
begin
  select * into v_shop from public.shops where owner_id = auth.uid();
  if not found then
    raise exception 'not_a_shop_account' using errcode = '42501';
  end if;
  if v_shop.status <> 'active' then
    raise exception 'shop_not_active' using errcode = 'P0001';
  end if;
  if not public.shop_has_active_subscription(v_shop.id) then
    raise exception 'subscription_inactive' using errcode = 'P0001';
  end if;

  insert into public.orders (shop_id, zone_id, dropoff_location, dropoff_address,
                             order_value_egp, delivery_fee_egp, note)
  values (v_shop.id, v_shop.zone_id,
          extensions.st_setsrid(extensions.st_makepoint(p_dropoff_lng, p_dropoff_lat), 4326)::extensions.geography,
          p_dropoff_address, coalesce(p_order_value, 0), p_delivery_fee, coalesce(p_note, ''))
  returning * into v_order;

  insert into public.order_contacts (order_id, customer_phone, customer_name)
  values (v_order.id, p_customer_phone, coalesce(p_customer_name, ''));

  return v_order;
end $$;

-- --------------------------------------------------------- cancel_order
-- The shop (or an admin) may cancel until the courier has picked the order up.
create function public.cancel_order(p_order uuid) returns public.orders
language plpgsql security definer set search_path = '' as $$
declare v_order public.orders;
begin
  update public.orders o
     set status = 'cancelled', cancelled_at = now()
   where o.id = p_order
     and o.status in ('requested', 'accepted')
     and (public.is_admin() or exists (
          select 1 from public.shops s where s.id = o.shop_id and s.owner_id = auth.uid()))
  returning * into v_order;

  if not found then
    if not public.can_see_order(p_order) then
      raise exception 'order_not_found' using errcode = 'P0002';
    end if;
    raise exception 'order_cannot_be_cancelled' using errcode = 'P0001';
  end if;
  return v_order;
end $$;

-- ------------------------------------------------------------ privileges
revoke all on public.orders, public.order_contacts, public.order_events from anon, authenticated;
grant select on public.orders, public.order_contacts, public.order_events to authenticated;

alter table public.orders enable row level security;
alter table public.order_contacts enable row level security;
alter table public.order_events enable row level security;

create policy orders_visible on public.orders for select to authenticated
  using (public.can_see_order(id));

create policy contacts_visible on public.order_contacts for select to authenticated
  using (exists (
    select 1 from public.orders o
    left join public.shops s on s.id = o.shop_id
    where o.id = order_id and (
      s.owner_id = auth.uid()
      or public.is_admin()
      or (o.courier_id = auth.uid() and o.status in ('accepted', 'picked_up'))
    )));

create policy events_visible on public.order_events for select to authenticated
  using (public.can_see_order(order_id));

-- Couriers may see the shop of an order they can see (name, location to pick up).
create policy shops_of_visible_orders on public.shops for select to authenticated
  using (exists (select 1 from public.orders o where o.shop_id = shops.id and public.can_see_order(o.id)));

-- Shops may see the courier (and their profile name) carrying their order.
create function public.courier_serves_my_shop(p_courier uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.orders o join public.shops s on s.id = o.shop_id
    where o.courier_id = p_courier and s.owner_id = auth.uid()
      and o.status in ('accepted', 'picked_up', 'delivered'))
$$;
create policy couriers_of_my_orders on public.couriers for select to authenticated
  using (public.courier_serves_my_shop(id));
create policy profiles_of_my_couriers on public.profiles for select to authenticated
  using (public.courier_serves_my_shop(id));

revoke execute on function public.create_order(double precision, double precision, text, text, numeric, numeric, text, text) from anon, public;
revoke execute on function public.cancel_order(uuid) from anon, public;
grant execute on function public.create_order(double precision, double precision, text, text, numeric, numeric, text, text) to authenticated;
grant execute on function public.cancel_order(uuid) to authenticated;
revoke execute on function public.log_order_event() from anon, authenticated, public;
