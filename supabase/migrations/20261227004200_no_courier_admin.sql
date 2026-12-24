-- The admin sees the same about every shop's waiting orders: which of them no courier on shift can take now.
create or replace function public.unserved_orders() returns table (order_id uuid)
language sql stable security definer set search_path = '' as $$
  select o.id
    from public.orders o join public.shops s on s.id = o.shop_id
   where (o.shop_id = public.my_shop_id() or public.is_admin()) and o.status = 'requested'
     and not exists (
       select 1 from public.couriers c left join public.courier_locations l on l.courier_id = c.id
        where c.zone_id = o.zone_id and c.status = 'approved' and c.is_available
          and public.courier_has_day_pass(c.id)
          and public.order_reaches(o.requested_at, s.location, l.location, l.updated_at))
$$;
