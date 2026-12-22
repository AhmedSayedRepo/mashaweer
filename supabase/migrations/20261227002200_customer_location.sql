-- The customer puts their own door on the map. The shop sends a link by WhatsApp (/l/<token>), the
-- customer taps "share my location", and the point goes to the order and to the shop's customer book,
-- so the next order needs no address. A tracking link (/t/<token>) does the same for an order without a pin.

create table public.location_requests (
  id uuid primary key default gen_random_uuid(),
  token text not null unique default replace(gen_random_uuid()::text, '-', ''),
  shop_id uuid not null references public.shops (id) on delete cascade,
  phone text not null check (phone ~ '^\+[0-9]{10,15}$'),
  -- The order made while the customer had not answered yet.
  order_id uuid references public.orders (id) on delete set null,
  lat double precision,
  lng double precision,
  answered_at timestamptz,
  created_at timestamptz not null default now(),
  check ((lat is null) = (lng is null) and (lat is null) = (answered_at is null))
);
create index location_requests_shop_phone_idx on public.location_requests (shop_id, phone);
create index location_requests_order_idx on public.location_requests (order_id);
create index location_requests_created_idx on public.location_requests (created_at);

revoke all on public.location_requests from anon, authenticated;
grant select on public.location_requests to authenticated;
alter table public.location_requests enable row level security;
-- The shop only: not other shops, not couriers, and not the admin, who doesn't see the customer book either.
create policy location_requests_shop on public.location_requests for select to authenticated
  using (shop_id = (select public.my_shop_id()));

-- An order without a pin sits on the shop's own point.
create function public.order_has_no_pin(p_order uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select extensions.st_dwithin(o.dropoff_location, s.location, 0.5)
    from public.orders o join public.shops s on s.id = o.shop_id where o.id = p_order
$$;

-- The link for one customer. Asked again within the day, the same link comes back until it is answered.
create function public.request_customer_location(p_phone text) returns table (id uuid, token text, shop_name text)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_shop public.shops;
  v_row public.location_requests;
begin
  -- Locked so that two taps don't make two links.
  select * into v_shop from public.shops s where s.id = public.my_shop_id() for update;
  if not found then raise exception 'not_a_shop_account' using errcode = '42501'; end if;
  if v_shop.status <> 'active' then raise exception 'shop_not_active' using errcode = 'P0001'; end if;
  if coalesce(p_phone, '') !~ '^\+[0-9]{10,15}$' then raise exception 'invalid_customer' using errcode = 'P0001'; end if;

  select * into v_row from public.location_requests r
   where r.shop_id = v_shop.id and r.phone = p_phone and r.answered_at is null and r.created_at > now() - interval '12 hours'
   order by r.created_at desc limit 1;
  if not found then
    if (select count(*) from public.location_requests r where r.shop_id = v_shop.id and r.created_at > now() - interval '1 day') >= 300 then
      raise exception 'too_many_location_links' using errcode = 'P0001';
    end if;
    insert into public.location_requests (shop_id, phone) values (v_shop.id, p_phone) returning * into v_row;
  end if;
  return query select v_row.id, v_row.token, v_shop.name;
end $$;

-- What the customer's page shows: who asks, and where to open the map. Nothing about the customer.
-- No row: the link is wrong or its day is over.
create function public.public_location_request(p_token text)
returns table (shop_name text, shop_lat double precision, shop_lng double precision, answered boolean)
language sql stable security definer set search_path = '' as $$
  select s.name, extensions.st_y(s.location::extensions.geometry), extensions.st_x(s.location::extensions.geometry), t.answered
    from (select r.shop_id, r.answered_at is not null as answered
            from public.location_requests r
           where length(p_token) = 32 and r.token = p_token and r.created_at > now() - interval '1 day'
          union all
          select o.shop_id, not public.order_has_no_pin(o.id)
            from public.orders o
           where length(p_token) = 32 and o.track_token = p_token and o.status in ('requested', 'accepted', 'picked_up')) t
    join public.shops s on s.id = t.shop_id
$$;

-- One answer per link. It never moves a pin that the shop put by hand.
create function public.share_my_location(p_token text, p_lat double precision, p_lng double precision) returns void
language plpgsql security definer set search_path = '' as $$
declare v_shop uuid; v_phone text; v_order uuid;
begin
  -- Inside Egypt.
  if p_lat is null or p_lng is null or not (p_lat between 21.9 and 31.8 and p_lng between 24.6 and 37) then
    raise exception 'invalid_location' using errcode = 'P0001';
  end if;
  if length(coalesce(p_token, '')) = 32 then
    update public.location_requests set lat = p_lat, lng = p_lng, answered_at = now()
     where token = p_token and answered_at is null and created_at > now() - interval '1 day'
    returning shop_id, phone, order_id into v_shop, v_phone, v_order;
    if v_shop is null then
      select o.shop_id, c.customer_phone, o.id into v_shop, v_phone, v_order
        from public.orders o left join public.order_contacts c on c.order_id = o.id
       where o.track_token = p_token and o.status in ('requested', 'accepted', 'picked_up') and public.order_has_no_pin(o.id)
         for update of o;
    end if;
  end if;
  if v_shop is null then raise exception 'location_link_finished' using errcode = 'P0002'; end if;

  update public.orders
     set dropoff_location = extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography
   where id = v_order and status in ('requested', 'accepted', 'picked_up') and public.order_has_no_pin(id);
  if v_phone ~ '^\+[0-9]{10,15}$' then
    perform public.remember_customer(v_shop, v_phone, '', '', p_lat, p_lng, false);
  end if;
end $$;

-- As before, and an order made before the customer answered waits for their point.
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
      from public.shops where id = public.my_shop_id();
    if not found then
      raise exception 'not_a_shop_account' using errcode = '42501';
    end if;
  end if;
  v_order := public.create_order(v_lng, v_lat, p_dropoff_address, p_customer_phone, p_delivery_fee,
                                 p_order_value, p_customer_name, p_note);
  if p_customer_phone ~ '^\+[0-9]{10,15}$' then
    perform public.remember_customer(v_order.shop_id, p_customer_phone, p_customer_name, p_dropoff_address,
      case when v_pinned then v_lat end, case when v_pinned then v_lng end, true);
    update public.location_requests set order_id = v_order.id
     where shop_id = v_order.shop_id and phone = p_customer_phone and answered_at is null and created_at > now() - interval '1 day';
  end if;
  return v_order;
end $$;

-- ------------------------------------------------------ who sees the door
-- Every courier who was offered an order could read the customer's exact point. Now only the one who
-- took it gets it, from courier_board and accept_order; the others see the address as the shop wrote it.
-- No app reads the column itself.
revoke select (dropoff_location) on public.orders from authenticated;
do $$
declare v_old text; v_new text;
begin
  select pg_get_functiondef('public.courier_board()'::regprocedure) into v_old;
  v_new := regexp_replace(v_old, '(extensions\.st_[yx]\(o\.dropoff_location::extensions\.geometry\))',
    'case when o.courier_id = v_courier.id then \1 end', 'g');
  if v_new = v_old then raise exception 'nothing to change in courier_board'; end if;
  execute v_new;
end $$;

-- ------------------------------------------------------ forgetting
-- A customer taken out of the book takes their links too.
create function public.forget_location_requests() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.location_requests where shop_id = old.shop_id and phone = old.phone;
  return null;
end $$;
create trigger shop_customers_forget_links after delete on public.shop_customers
  for each row execute function public.forget_location_requests();

do $$
declare v_old text; v_new text;
begin
  select pg_get_functiondef('public.admin_erase_user(uuid)'::regprocedure) into v_old;
  v_new := replace(v_old, 'delete from public.shop_customers where shop_id = v_shop;',
    'delete from public.location_requests where shop_id = v_shop;
  delete from public.shop_customers where shop_id = v_shop;');
  if v_new = v_old then raise exception 'nothing to change in admin_erase_user'; end if;
  execute v_new;
  -- The answer lives in the customer book; the links themselves go after two days.
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    execute $c$ select cron.schedule('clean-location-requests', '23 1 * * *', 'delete from public.location_requests where created_at < now() - interval ''2 days''') $c$;
  end if;
end $$;

-- ------------------------------------------------------ privileges
revoke execute on function public.order_has_no_pin(uuid), public.forget_location_requests() from anon, authenticated, public;
revoke execute on function public.request_customer_location(text), public.public_location_request(text),
  public.share_my_location(text, double precision, double precision) from anon, authenticated, public;
grant execute on function public.request_customer_location(text) to authenticated;
grant execute on function public.public_location_request(text), public.share_my_location(text, double precision, double precision)
  to anon, authenticated;
