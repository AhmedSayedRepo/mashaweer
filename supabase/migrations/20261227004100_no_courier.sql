-- An order that no courier can take was silent: a shift left open overnight has no fees for the new day,
-- so its courier heard nothing, and the shop saw only "waiting". Now each side is told why.

-- Whether the signed-in courier's fees for today are recorded.
create function public.my_day_pass() returns boolean
language sql stable security definer set search_path = '' as $$
  select public.courier_has_day_pass(auth.uid())
$$;

-- The shop's waiting orders that no courier on shift can take now.
create function public.unserved_orders() returns table (order_id uuid)
language sql stable security definer set search_path = '' as $$
  select o.id
    from public.orders o join public.shops s on s.id = o.shop_id
   where o.shop_id = public.my_shop_id() and o.status = 'requested'
     and not exists (
       select 1 from public.couriers c left join public.courier_locations l on l.courier_id = c.id
        where c.zone_id = o.zone_id and c.status = 'approved' and c.is_available
          and public.courier_has_day_pass(c.id)
          and public.order_reaches(o.requested_at, s.location, l.location, l.updated_at))
$$;

-- A courier on shift who did not pay today hears so with the first order near them, once a day.
create function public.tell_unpaid_couriers() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  for v in
    select c.id
      from public.couriers c
      join public.shops s on s.id = new.shop_id
      left join public.courier_locations l on l.courier_id = c.id
     where c.zone_id = new.zone_id and c.status = 'approved' and c.is_available
       and not public.courier_has_day_pass(c.id)
       and public.order_reaches(new.requested_at, s.location, l.location, l.updated_at)
  loop
    if public.first_time(concat_ws(':', 'unpaid', v, public.cairo_today())) then
      perform public.send_push(public.user_push_tokens(v), 'فيه أوردر قريب منك',
        'رسوم النهارده لسه ما اتسجّلتش. ادفعها للإدارة عشان تقدر تقبل الأوردرات.', '{}'::jsonb);
    end if;
  end loop;
  return null;
end $$;
create trigger orders_tell_unpaid after insert on public.orders
  for each row when (new.status = 'requested') execute function public.tell_unpaid_couriers();

-- Once the fees are recorded, the courier hears about an order that is still waiting near them.
create function public.tell_paid_courier() returns trigger
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  if new.pass_date <> public.cairo_today() then return null; end if;
  select count(*) into n
    from public.couriers c
    join public.orders o on o.zone_id = c.zone_id and o.status = 'requested'
         and public.order_open_to(o.offered_to, o.offered_until, c.id)
    join public.shops s on s.id = o.shop_id
    left join public.courier_locations l on l.courier_id = c.id
   where c.id = new.courier_id and c.status = 'approved' and c.is_available
     and public.order_reaches(o.requested_at, s.location, l.location, l.updated_at);
  if n > 0 then
    perform public.send_push(public.user_push_tokens(new.courier_id), 'أوردر مستني طيار',
      'رسوم النهارده اتسجّلت. افتح التطبيق واقبل الأوردر.', '{}'::jsonb);
  end if;
  return null;
end $$;
create trigger day_passes_tell_courier after insert on public.courier_day_passes
  for each row execute function public.tell_paid_courier();

revoke execute on function public.tell_unpaid_couriers(), public.tell_paid_courier() from anon, authenticated, public;
revoke execute on function public.my_day_pass(), public.unserved_orders() from anon, public;
grant execute on function public.my_day_pass(), public.unserved_orders() to authenticated;
