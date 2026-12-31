-- Test fixtures, loaded after migrations. Builds a small world inside the test transaction.
-- Hadayek El Ahram shop at (31.0850, 29.9760); courier "near" ~1 km away, "far" ~8 km away.

create table tests.ids (name text primary key, id uuid not null);
grant select on tests.ids to public;

create function tests.id(p_name text) returns uuid
language sql stable security definer as $$ select id from tests.ids where name = p_name $$;

create function tests.seed_world() returns void
language plpgsql security definer as $$
declare
  v_zone uuid; v_zone2 uuid;
  v_admin uuid; v_shop_owner uuid; v_shop2_owner uuid;
  v_c1 uuid; v_c2 uuid; v_cfar uuid; v_cother uuid;
  v_shop uuid; v_shop2 uuid;
begin
  insert into public.zones (name) values ('حدائق الأهرام') returning id into v_zone;
  insert into public.zones (name) values ('فيصل') returning id into v_zone2;

  v_admin := tests.create_user('+201000000001', 'admin');
  update public.profiles set role = 'admin' where id = v_admin;
  v_shop_owner := tests.create_user('+201000000002', 'shop');
  v_shop2_owner := tests.create_user('+201000000003', 'shop');
  v_c1 := tests.create_user('+201000000011', 'courier');
  v_c2 := tests.create_user('+201000000012', 'courier');
  v_cfar := tests.create_user('+201000000013', 'courier');
  v_cother := tests.create_user('+201000000014', 'courier');

  insert into public.shops (owner_id, name, location, zone_id, status)
  values (v_shop_owner, 'صيدلية الهرم', 'SRID=4326;POINT(31.0850 29.9760)', v_zone, 'active')
  returning id into v_shop;
  insert into public.shops (owner_id, name, location, zone_id, status)
  values (v_shop2_owner, 'سوبر ماركت النور', 'SRID=4326;POINT(31.0900 29.9800)', v_zone, 'active')
  returning id into v_shop2;

  insert into public.subscriptions (shop_id, amount_egp, starts_on, ends_on, method)
  values (v_shop, 2500, public.cairo_today() - 5, public.cairo_today() + 25, 'cash'),
         (v_shop2, 2500, public.cairo_today() - 5, public.cairo_today() + 25, 'cash');

  insert into public.couriers (id, plate_number, zone_id, status, is_available) values
    (v_c1, 'م ط 123', v_zone, 'approved', true),
    (v_c2, 'م ط 456', v_zone, 'approved', true),
    (v_cfar, 'م ط 789', v_zone, 'approved', true),
    (v_cother, 'ف ي 111', v_zone2, 'approved', true);
  update public.profiles set full_name = 'محمود' where id = v_c1;

  insert into public.courier_day_passes (courier_id, pass_date, amount_egp)
  select unnest(array[v_c1, v_c2, v_cfar, v_cother]), public.cairo_today(), 50;

  insert into tests.ids values
    ('zone', v_zone), ('zone2', v_zone2), ('admin', v_admin),
    ('shop_owner', v_shop_owner), ('shop2_owner', v_shop2_owner),
    ('shop', v_shop), ('shop2', v_shop2),
    ('c1', v_c1), ('c2', v_c2), ('cfar', v_cfar), ('cother', v_cother);

  -- Orders here share one customer. The tests of joining them turn it on themselves (630).
  update public.app_settings set value = '0' where key = 'join_same_customer';
  -- Likewise the messages to customers (660) and the trip's distance and time (670).
  update public.app_settings set value = '1' where key = 'customer_messages';
  update public.app_settings set value = '0' where key = 'trip_range_m';
  update public.app_settings set value = '600' where key = 'delivery_sla_min';
end $$;

-- Places an order as the main shop and returns its id (runs with the caller's role reset).
create function tests.place_order(p_owner text default 'shop_owner') returns uuid
language plpgsql as $$
declare v_id uuid;
begin
  perform tests.login_as(tests.id(p_owner));
  select id into v_id from public.create_order(31.0870, 29.9770, 'شارع 5، عمارة 12، الدور 3',
                                               '+201234567890', 25, 300, 'عم محمد', 'اتصل قبل ما توصل');
  perform tests.logout();
  return v_id;
end $$;

grant execute on all functions in schema tests to public;
