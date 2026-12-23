-- For the admin: the shops' money that couriers still hold, of one courier or of everyone. The same
-- rule as the end of a shift (set_courier_availability): a transfer counts only once the shop refused
-- it, and a shop whose account was erased is owed nothing. Being off shift changes nothing here.
create function public.admin_courier_cash(p_courier uuid default null)
returns table (
  order_id uuid, courier_id uuid, courier_name text, courier_phone text, shop_id uuid, shop_name text,
  amount_egp numeric, delivered_at timestamptz
)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if not public.is_admin() then raise exception 'admin_only' using errcode = '42501'; end if;
  return query
    select m.order_id, m.courier_id, nullif(trim(cp.full_name), ''), cp.phone, m.shop_id, s.name, m.amount_egp, m.delivered_at
      from public.order_cash m
      join public.profiles cp on cp.id = m.courier_id
      join public.shops s on s.id = m.shop_id
      join public.profiles sp on sp.id = s.owner_id
      left join public.order_transfers t on t.order_id = m.order_id
     where m.received_at is null and (p_courier is null or m.courier_id = p_courier)
       and (t.state is null or t.state = 'refused') and coalesce(s.phone, sp.phone) is not null
     order by m.delivered_at;
end $$;
revoke execute on function public.admin_courier_cash(uuid) from anon, public;
grant execute on function public.admin_courier_cash(uuid) to authenticated;
