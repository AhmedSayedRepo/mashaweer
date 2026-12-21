-- Phase 2: each shop's customer book. Filled automatically from every courier request and by
-- importing a CSV; the shop app searches it so a repeat customer is one tap, not retyped.

create table public.shop_customers (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops (id) on delete cascade,
  phone text not null check (phone ~ '^\+[0-9]{10,15}$'),
  name text not null default '',
  address text not null default '',
  lat double precision check (lat between -90 and 90),
  lng double precision check (lng between -180 and 180),
  orders_count integer not null default 0,
  last_order_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (shop_id, phone),
  check ((lat is null) = (lng is null))
);
create index shop_customers_recent_idx on public.shop_customers (shop_id, last_order_at desc nulls last);

revoke all on public.shop_customers from anon, authenticated;
-- Reads go through RLS; every write goes through the functions below, like the rest of the schema.
grant select on public.shop_customers to authenticated;
alter table public.shop_customers enable row level security;

create function public.owns_shop(p_shop uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.shops where id = p_shop and owner_id = auth.uid())
$$;
revoke execute on function public.owns_shop(uuid) from anon, public;
grant execute on function public.owns_shop(uuid) to authenticated;

create policy shop_customers_owner_select on public.shop_customers for select to authenticated
  using (public.owns_shop(shop_id));

-- Saves (or refreshes) the customer of a new order. A pin, when given, replaces the saved one;
-- an empty name keeps the saved name.
create function public.remember_customer(
  p_shop uuid, p_phone text, p_name text, p_address text,
  p_lat double precision, p_lng double precision, p_counts boolean
) returns void
language sql security definer set search_path = '' as $$
  insert into public.shop_customers as c (shop_id, phone, name, address, lat, lng, orders_count, last_order_at)
  values (p_shop, p_phone, coalesce(trim(p_name), ''), coalesce(trim(p_address), ''), p_lat, p_lng,
          case when p_counts then 1 else 0 end, case when p_counts then now() end)
  on conflict (shop_id, phone) do update set
    name = coalesce(nullif(excluded.name, ''), c.name),
    address = coalesce(nullif(excluded.address, ''), c.address),
    lat = coalesce(excluded.lat, c.lat),
    lng = coalesce(excluded.lng, c.lng),
    orders_count = c.orders_count + excluded.orders_count,
    last_order_at = coalesce(excluded.last_order_at, c.last_order_at),
    updated_at = now()
$$;
revoke execute on function public.remember_customer(uuid, text, text, text, double precision, double precision, boolean)
  from anon, authenticated, public;

-- request_courier, same signature, now also remembers the customer.
create or replace function public.request_courier(
  p_dropoff_address text, p_customer_phone text, p_delivery_fee numeric,
  p_order_value numeric default 0, p_customer_name text default '', p_note text default '',
  p_dropoff_lat double precision default null, p_dropoff_lng double precision default null
) returns public.orders
language plpgsql security definer set search_path = '' as $$
declare
  v_lng double precision; v_lat double precision;
  v_order public.orders;
  v_pinned boolean := p_dropoff_lat is not null and p_dropoff_lng is not null;
begin
  if v_pinned then
    v_lng := p_dropoff_lng; v_lat := p_dropoff_lat;
  else
    select extensions.st_x(location::extensions.geometry), extensions.st_y(location::extensions.geometry)
      into v_lng, v_lat
      from public.shops where owner_id = auth.uid();
    if not found then
      raise exception 'not_a_shop_account' using errcode = '42501';
    end if;
  end if;
  v_order := public.create_order(v_lng, v_lat, p_dropoff_address, p_customer_phone, p_delivery_fee,
                                 p_order_value, p_customer_name, p_note);
  if p_customer_phone ~ '^\+[0-9]{10,15}$' then
    perform public.remember_customer(v_order.shop_id, p_customer_phone, p_customer_name, p_dropoff_address,
      case when v_pinned then v_lat end, case when v_pinned then v_lng end, true);
  end if;
  return v_order;
end $$;

-- Bulk import from the app (a parsed CSV). Returns how many rows were saved.
create function public.import_shop_customers(p_rows jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_shop uuid;
  v_row jsonb;
  v_count integer := 0;
begin
  select id into v_shop from public.shops where owner_id = auth.uid();
  if not found then
    raise exception 'not_a_shop_account' using errcode = '42501';
  end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 5000 then
    raise exception 'too_many_rows' using errcode = '22023';
  end if;
  for v_row in select * from jsonb_array_elements(p_rows) loop
    if (v_row ->> 'phone') ~ '^\+[0-9]{10,15}$' then
      perform public.remember_customer(v_shop, v_row ->> 'phone', left(coalesce(v_row ->> 'name', ''), 200),
        left(coalesce(v_row ->> 'address', ''), 500), null, null, false);
      v_count := v_count + 1;
    end if;
  end loop;
  return v_count;
end $$;
revoke execute on function public.import_shop_customers(jsonb) from anon, public;
grant execute on function public.import_shop_customers(jsonb) to authenticated;

create function public.update_shop_customer(
  p_customer uuid, p_name text, p_address text,
  p_lat double precision default null, p_lng double precision default null
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.shop_customers
     set name = left(coalesce(trim(p_name), ''), 200), address = left(coalesce(trim(p_address), ''), 500),
         lat = p_lat, lng = p_lng, updated_at = now()
   where id = p_customer and public.owns_shop(shop_id);
  if not found then raise exception 'customer_not_found' using errcode = 'P0002'; end if;
end $$;

create function public.delete_shop_customer(p_customer uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.shop_customers where id = p_customer and public.owns_shop(shop_id);
  if not found then raise exception 'customer_not_found' using errcode = 'P0002'; end if;
end $$;

revoke execute on function public.update_shop_customer(uuid, text, text, double precision, double precision) from anon, public;
revoke execute on function public.delete_shop_customer(uuid) from anon, public;
grant execute on function public.update_shop_customer(uuid, text, text, double precision, double precision) to authenticated;
grant execute on function public.delete_shop_customer(uuid) to authenticated;
