-- Self-registration for shops and couriers. Both start 'pending' until an admin approves.

create function public.register_shop(
  p_name text, p_category text, p_lng double precision, p_lat double precision,
  p_address text, p_zone uuid, p_phone text default null
) returns public.shops
language plpgsql security definer set search_path = '' as $$
declare v_shop public.shops;
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and role = 'shop') then
    raise exception 'not_a_shop_account' using errcode = '42501';
  end if;
  insert into public.shops (owner_id, name, category, phone, location, address_text, zone_id)
  values (auth.uid(), p_name, coalesce(p_category, 'other'), p_phone,
          extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography,
          coalesce(p_address, ''), p_zone)
  returning * into v_shop;
  return v_shop;
end $$;

create function public.register_courier(p_plate text, p_zone uuid)
returns public.couriers
language plpgsql security definer set search_path = '' as $$
declare v_courier public.couriers;
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and role = 'courier') then
    raise exception 'not_a_courier_account' using errcode = '42501';
  end if;
  insert into public.couriers (id, plate_number, zone_id)
  values (auth.uid(), coalesce(p_plate, ''), p_zone)
  returning * into v_courier;
  return v_courier;
end $$;

revoke execute on function public.register_shop(text, text, double precision, double precision, text, uuid, text) from anon, public;
revoke execute on function public.register_courier(text, uuid) from anon, public;
grant execute on function public.register_shop(text, text, double precision, double precision, text, uuid, text) to authenticated;
grant execute on function public.register_courier(text, uuid) to authenticated;
