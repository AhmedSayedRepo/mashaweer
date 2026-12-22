-- The receipt: the courier photographs it when picking the order up, and the shop, the admins and
-- the customer (from the tracking link) can open it. It can show a name, a phone number and an
-- address, so nobody else can.

-- When the photo was taken. The file is always <order id>/receipt, so a new photo replaces the old one.
alter table public.orders add column receipt_at timestamptz;
grant select (receipt_at) on public.orders to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('order-receipts', 'order-receipts', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'image/heic'])
on conflict (id) do nothing;

-- The courier adds it while carrying the order, and afterwards it is a record that stays as it is.
create function public.carries_order_of_file(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.orders o
                  where o.id::text || '/receipt' = p_name and o.courier_id = auth.uid() and o.status in ('accepted', 'picked_up'))
$$;
create policy order_receipts_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'order-receipts' and public.carries_order_of_file(name));
create policy order_receipts_update on storage.objects for update to authenticated
  using (bucket_id = 'order-receipts' and public.carries_order_of_file(name))
  with check (bucket_id = 'order-receipts' and public.carries_order_of_file(name));
-- The same people who may read the customer's name and number (contacts_visible).
create policy order_receipts_select on storage.objects for select to authenticated
  using (bucket_id = 'order-receipts' and (
    (select public.is_admin())
    or public.carries_order_of_file(name)
    or exists (select 1 from public.orders o where o.id::text || '/receipt' = name and o.shop_id = public.my_shop_id())));
create policy order_receipts_admin_delete on storage.objects for delete to authenticated
  using (bucket_id = 'order-receipts' and (select public.is_admin()));

-- Called after the upload: from here on everyone sees that the order has a receipt.
create function public.attach_order_receipt(p_order uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.orders
    where id = p_order and courier_id = auth.uid() and status in ('accepted', 'picked_up') for update;
  if not found then raise exception 'order_not_found' using errcode = 'P0002'; end if;
  if not exists (select 1 from storage.objects where bucket_id = 'order-receipts' and name = p_order::text || '/receipt') then
    raise exception 'invalid_document' using errcode = 'P0001';
  end if;
  update public.orders set receipt_at = now() where id = p_order;
end $$;

-- For the order-receipt Edge Function: where the photo behind a tracking link is, for as long as the link works.
create function public.order_receipt_file(p_token text) returns text
language sql stable security definer set search_path = '' as $$
  select o.id::text || '/receipt' from public.orders o
   where length(p_token) = 32 and o.track_token = p_token and o.receipt_at is not null
     and coalesce(o.delivered_at, o.cancelled_at, now()) > now() - interval '1 day'
$$;

-- Erasing a shop: the dashboard deletes the photos first, and its orders stop saying that they have one.
do $$
declare v_old text; v_new text;
begin
  select pg_get_functiondef('public.admin_erase_user(uuid)'::regprocedure) into v_old;
  v_new := replace(v_old, 'set dropoff_address = ''ممسوح'', note = '''',', 'set dropoff_address = ''ممسوح'', note = '''', receipt_at = null,');
  if v_new = v_old then raise exception 'nothing to change in admin_erase_user'; end if;
  execute v_new;
end $$;

-- ------------------------------------------------------ boards
-- As before, plus: whether the order has a receipt.
drop function public.courier_board();
create function public.courier_board()
returns table (
  id uuid, status public.order_status, mine boolean,
  shop_name text, shop_address text, shop_phone text, shop_lat double precision, shop_lng double precision,
  dropoff_address text, dropoff_lat double precision, dropoff_lng double precision,
  delivery_fee_egp numeric, order_value_egp numeric, note text,
  customer_name text, customer_phone text,
  requested_at timestamptz, accepted_at timestamptz, picked_up_at timestamptz, distance_m double precision,
  needs_code boolean, has_receipt boolean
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
           public.setting_int('delivery_code_required') = 1, o.receipt_at is not null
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
  my_rating smallint, delivery_code text, has_receipt boolean
)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare v_shop uuid;
begin
  select s.id into v_shop from public.shops s where s.id = public.my_shop_id();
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
           r.stars, public.shown_delivery_code(o.id, o.status), o.receipt_at is not null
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

drop function public.public_order_track(text);
create function public.public_order_track(p_token text)
returns table (
  status public.order_status, shop_name text, shop_phone text,
  shop_lat double precision, shop_lng double precision,
  dropoff_lat double precision, dropoff_lng double precision,
  courier_name text, courier_lat double precision, courier_lng double precision, courier_seen_at timestamptz,
  requested_at timestamptz, accepted_at timestamptz, picked_up_at timestamptz,
  delivered_at timestamptz, cancelled_at timestamptz,
  delivery_code text, has_receipt boolean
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
         public.shown_delivery_code(o.id, o.status), o.receipt_at is not null
    from public.orders o
    join public.shops s on s.id = o.shop_id
    join public.profiles sp on sp.id = s.owner_id
    left join public.profiles cp on cp.id = o.courier_id
    left join public.courier_locations l on l.courier_id = o.courier_id
   where length(p_token) = 32 and o.track_token = p_token
     and coalesce(o.delivered_at, o.cancelled_at, now()) > now() - interval '1 day'
$$;

-- ------------------------------------------------------ privileges
revoke execute on function public.carries_order_of_file(text), public.attach_order_receipt(uuid), public.order_receipt_file(text),
  public.courier_board(), public.shop_board(integer), public.public_order_track(text) from anon, authenticated, public;
grant execute on function public.carries_order_of_file(text), public.attach_order_receipt(uuid),
  public.courier_board(), public.shop_board(integer) to authenticated;
grant execute on function public.public_order_track(text) to anon, authenticated;
grant execute on function public.order_receipt_file(text) to service_role;
