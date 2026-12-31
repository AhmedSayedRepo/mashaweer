-- The delivery fee: one fixed sum, or by distance. By distance, the admin writes what the longest trip
-- costs and how long that is (Hadayek El Ahram from one end to the other, about 4.25 km in a straight
-- line on the app's own map), and a trip costs its share, never under the minimum. Both distances are
-- straight lines. A door that isn't known on the map costs the fixed sum. A restaurant has its own sum.

insert into public.app_settings (key, value) values
  ('delivery_fee_auto', '0'), ('delivery_fee_fixed', '25'), ('delivery_fee_full', '30'),
  ('delivery_span_m', '4250'), ('delivery_fee_min', '0'), ('restaurant_fee', '0'),
  -- The share of a late restaurant order's delivery fee that the courier's terms take from them, and after
  -- how many minutes from the courier's pickup it is late (0: no deduction).
  ('late_restaurant_cut_pct', '50'), ('late_restaurant_min', '20')
on conflict (key) do nothing;

create function public.delivery_fee_for(p_shop uuid, p_door extensions.geography) returns numeric
language sql stable security definer set search_path = '' as $$
  select case
    when s.is_restaurant and public.setting_int('restaurant_fee') > 0 then public.setting_int('restaurant_fee')::numeric
    when public.setting_int('delivery_fee_auto') = 1 and p_door is not null and not extensions.st_dwithin(s.location, p_door, 0.5)
      then greatest(public.setting_int('delivery_fee_min')::numeric,
             round((public.setting_int('delivery_fee_full') * extensions.st_distance(s.location, p_door)
                    / public.setting_int('delivery_span_m'))::numeric))
    else public.setting_int('delivery_fee_fixed')::numeric end
    from public.shops s where s.id = p_shop
$$;
revoke execute on function public.delivery_fee_for(uuid, extensions.geography) from anon, authenticated, public;

-- What the shop's form shows before it asks. `how`: 'restaurant', 'distance' or 'fixed'.
create function public.delivery_fee_quote(p_lat double precision default null, p_lng double precision default null)
returns table (fee numeric, how text)
language sql stable security definer set search_path = '' as $$
  select public.delivery_fee_for(s.id, case when public.valid_point(p_lat, p_lng)
           then extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography end),
         case when s.is_restaurant and public.setting_int('restaurant_fee') > 0 then 'restaurant'
              when public.setting_int('delivery_fee_auto') = 1 and public.valid_point(p_lat, p_lng) then 'distance'
              else 'fixed' end
    from public.shops s where s.id = public.my_shop_id()
$$;
revoke execute on function public.delivery_fee_quote(double precision, double precision) from anon, public;
grant execute on function public.delivery_fee_quote(double precision, double precision) to authenticated;

create function public.admin_save_delivery_rules(
  p_auto boolean, p_fixed integer, p_full integer, p_span_m integer, p_min integer, p_restaurant integer, p_range_m integer,
  p_late_cut integer default null, p_late_min integer default null
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admin_only' using errcode = '42501'; end if;
  if (p_auto is not null and p_fixed between 0 and 10000 and p_full between 1 and 10000 and p_span_m between 500 and 50000
      and p_min between 0 and 10000 and p_restaurant between 0 and 10000 and p_range_m between 0 and 50000
      and coalesce(p_late_cut, 0) between 0 and 100 and coalesce(p_late_min, 0) between 0 and 240) is not true then
    raise exception 'invalid_setting' using errcode = 'P0001';
  end if;
  update public.app_settings a set value = v.value, updated_at = now()
    from (values ('delivery_fee_auto', to_jsonb(p_auto::integer)), ('delivery_fee_fixed', to_jsonb(p_fixed)),
                 ('delivery_fee_full', to_jsonb(p_full)), ('delivery_span_m', to_jsonb(p_span_m)),
                 ('delivery_fee_min', to_jsonb(p_min)), ('restaurant_fee', to_jsonb(p_restaurant)),
                 ('trip_range_m', to_jsonb(p_range_m)), ('late_restaurant_cut_pct', to_jsonb(p_late_cut)),
                 ('late_restaurant_min', to_jsonb(p_late_min))) v (key, value)
   where a.key = v.key and v.value is not null and a.value is distinct from v.value;
end $$;
revoke execute on function public.admin_save_delivery_rules(boolean, integer, integer, integer, integer, integer, integer, integer, integer) from anon, public;
grant execute on function public.admin_save_delivery_rules(boolean, integer, integer, integer, integer, integer, integer, integer, integer) to authenticated;

-- A fee sent as null is worked out here. An app not updated yet, or a fee printed on a receipt, sends its own.
do $$
declare v_request regprocedure; v_old text; v_new text;
begin
  select p.oid into strict v_request from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'request_courier';
  v_old := pg_get_functiondef(v_request);
  v_new := replace(v_old, 'public.create_order(v_lng, v_lat, p_dropoff_address, p_customer_phone, p_delivery_fee,',
    'public.create_order(v_lng, v_lat, p_dropoff_address, p_customer_phone,
     coalesce(p_delivery_fee, public.delivery_fee_for(public.my_shop_id(),
       case when v_pinned then extensions.st_setsrid(extensions.st_makepoint(v_lng, v_lat), 4326)::extensions.geography end)),');
  if v_new = v_old then raise exception 'nothing to change in request_courier'; end if;
  execute v_new;
end $$;
