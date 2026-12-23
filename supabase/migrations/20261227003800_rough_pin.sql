-- The shop app puts a pin on the map from the words of an address: the middle of its street, or a door
-- near it. Until the shop moves it, it is a rough one. The courier gets it, with a word that it is rough;
-- the customer is still asked for their door, and the customer book doesn't remember it as theirs.

alter table public.orders add column dropoff_rough boolean not null default false;
grant select (dropoff_rough) on public.orders to authenticated;

-- A rough pin is on the map, and the customer's own point still takes its place.
create or replace function public.order_has_no_pin(p_order uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select o.dropoff_rough or extensions.st_dwithin(o.dropoff_location, s.location, 0.5)
    from public.orders o join public.shops s on s.id = o.shop_id where o.id = p_order
$$;

create function pg_temp.patch(p_function regprocedure, p_from text, p_to text) returns void
language plpgsql as $$
declare v_old text := pg_get_functiondef(p_function); v_new text := replace(v_old, p_from, p_to);
begin
  if v_new = v_old then raise exception 'nothing to change in %', p_function; end if;
  execute v_new;
end $$;

select pg_temp.patch('public.share_my_location(text, double precision, double precision)',
  'set dropoff_location = ', 'set dropoff_rough = false, dropoff_location = ');

-- To the customer it is no pin at all: their page asks for their location, as it does without one.
select pg_temp.patch('public.public_order_track(text)', 'extensions.st_y(o.dropoff_location::extensions.geometry)',
  'extensions.st_y(case when o.dropoff_rough then s.location else o.dropoff_location end::extensions.geometry)');
select pg_temp.patch('public.public_order_track(text)', 'extensions.st_x(o.dropoff_location::extensions.geometry)',
  'extensions.st_x(case when o.dropoff_rough then s.location else o.dropoff_location end::extensions.geometry)');

-- In the note, so that the courier apps already on the phones say it too.
select pg_temp.patch('public.courier_board()', 'o.note,',
  $x$case when o.dropoff_rough and o.courier_id = v_courier.id
                then concat_ws(' — ', 'الدبوس على الخريطة تقريبي، اسأل العميل على المكان بالظبط.', nullif(o.note, ''))
                else o.note end,$x$);

drop function public.request_courier(text, text, numeric, numeric, text, text, double precision, double precision);
create function public.request_courier(
  p_dropoff_address text, p_customer_phone text, p_delivery_fee numeric,
  p_order_value numeric default 0, p_customer_name text default '', p_note text default '',
  p_dropoff_lat double precision default null, p_dropoff_lng double precision default null,
  p_dropoff_rough boolean default false
) returns public.orders
language plpgsql security definer set search_path = '' as $$
declare
  v_lng double precision; v_lat double precision;
  v_order public.orders;
  v_pinned boolean := p_dropoff_lat is not null and p_dropoff_lng is not null;
  v_rough boolean := v_pinned and coalesce(p_dropoff_rough, false);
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
  if v_rough then
    update public.orders set dropoff_rough = true where id = v_order.id returning * into v_order;
  end if;
  if p_customer_phone ~ '^\+[0-9]{10,15}$' then
    perform public.remember_customer(v_order.shop_id, p_customer_phone, p_customer_name, p_dropoff_address,
      case when v_pinned and not v_rough then v_lat end, case when v_pinned and not v_rough then v_lng end, true);
    update public.location_requests set order_id = v_order.id
     where shop_id = v_order.shop_id and phone = p_customer_phone and answered_at is null and created_at > now() - interval '1 day';
  end if;
  return v_order;
end $$;
revoke execute on function public.request_courier(text, text, numeric, numeric, text, text, double precision, double precision, boolean) from anon, public;
grant execute on function public.request_courier(text, text, numeric, numeric, text, text, double precision, double precision, boolean) to authenticated;
