-- The money a courier collected from the customer, until the shop has it in hand. A row is written
-- when an order with a value to collect is delivered. Orders delivered before this have no row, so
-- none of them turns up as unpaid. Only the shop says that the money arrived, or the shop's own Relay,
-- which reads its bank's messages (20261227003000_transfers.sql).

create table public.order_cash (
  order_id uuid primary key references public.orders (id) on delete cascade,
  shop_id uuid not null references public.shops (id),
  courier_id uuid not null references public.couriers (id),
  -- The order's value. The delivery fee is the courier's and stays with them.
  amount_egp numeric(10,2) not null check (amount_egp > 0),
  delivered_at timestamptz not null default now(),
  received_at timestamptz,
  received_by uuid references public.profiles (id),
  -- Who said so: a person in the shop, or its Relay.
  received_via text check (received_via in ('shop', 'relay')),
  check ((received_at is null) = (received_via is null))
);
create index order_cash_shop_idx on public.order_cash (shop_id, received_at);
create index order_cash_courier_out_idx on public.order_cash (courier_id) where received_at is null;
-- Read and written only through the functions below.
revoke all on public.order_cash from anon, authenticated;
alter table public.order_cash enable row level security;

create function public.add_order_cash() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.order_cash (order_id, shop_id, courier_id, amount_egp, delivered_at)
  values (new.id, new.shop_id, new.courier_id, new.order_value_egp, coalesce(new.delivered_at, now()))
  on conflict (order_id) do nothing;
  return null;
end $$;
-- Whoever closes the order: the courier, with a code or without, or the admin.
create trigger orders_cash_due after update of status on public.orders for each row
  when (new.status = 'delivered' and old.status is distinct from new.status and new.order_value_egp > 0 and new.courier_id is not null)
  execute function public.add_order_cash();

-- Everything still with couriers, however old, and what the shop received in the last week.
create function public.shop_cash()
returns table (
  order_id uuid, courier_id uuid, courier_name text, courier_phone text, dropoff_address text,
  amount_egp numeric, delivered_at timestamptz, received_at timestamptz, received_by_name text, received_by_me boolean
)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare v_shop uuid := public.my_shop_id();
begin
  if v_shop is null then raise exception 'not_a_shop_account' using errcode = '42501'; end if;
  return query
    select m.order_id, m.courier_id, nullif(trim(cp.full_name), ''), cp.phone, o.dropoff_address,
           m.amount_egp, m.delivered_at, m.received_at, nullif(trim(rp.full_name), ''), m.received_by is not distinct from auth.uid()
      from public.order_cash m
      join public.orders o on o.id = m.order_id
      join public.profiles cp on cp.id = m.courier_id
      left join public.profiles rp on rp.id = m.received_by
     where m.shop_id = v_shop and (m.received_at is null or m.received_at > now() - interval '7 days')
     order by m.received_at desc nulls first, m.delivered_at;
end $$;

-- The shop has the money of these orders. Returns how much of it was not confirmed before, so two
-- people confirming at once, or a second tap, change nothing. One wrong order and none is confirmed.
create function public.shop_receive_cash(p_orders uuid[]) returns numeric
language plpgsql security definer set search_path = '' as $$
declare v_shop uuid := public.my_shop_id(); v_total numeric := 0; v record;
begin
  if v_shop is null then raise exception 'not_a_shop_account' using errcode = '42501'; end if;
  if coalesce(cardinality(p_orders), 0) = 0
     or exists (select 1 from unnest(p_orders) u (id)
                 where not exists (select 1 from public.order_cash m where m.order_id = u.id and m.shop_id = v_shop)) then
    raise exception 'order_not_found' using errcode = 'P0002';
  end if;
  for v in
    with got as (
      update public.order_cash set received_at = now(), received_by = auth.uid(), received_via = 'shop'
       where order_id = any (p_orders) and received_at is null
      returning courier_id, amount_egp)
    select g.courier_id, sum(g.amount_egp) as amount from got g group by g.courier_id
  loop
    v_total := v_total + v.amount;
    perform public.send_push(public.user_push_tokens(v.courier_id), 'المحل استلم الفلوس',
      (select name from public.shops where id = v_shop) || ' أكّد استلام ' || trim_scale(v.amount)::text || ' جنيه منك.',
      jsonb_build_object('cash', true));
  end loop;
  return v_total;
end $$;

-- What the courier still owes each shop. An erased shop (no number left) is owed nothing.
create function public.courier_cash()
returns table (order_id uuid, shop_id uuid, shop_name text, shop_phone text, dropoff_address text, amount_egp numeric, delivered_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if not exists (select 1 from public.couriers where id = auth.uid()) then
    raise exception 'not_a_courier_account' using errcode = '42501';
  end if;
  return query
    select m.order_id, m.shop_id, s.name, coalesce(s.phone, sp.phone), o.dropoff_address, m.amount_egp, m.delivered_at
      from public.order_cash m
      join public.orders o on o.id = m.order_id
      join public.shops s on s.id = m.shop_id
      join public.profiles sp on sp.id = s.owner_id
     where m.courier_id = auth.uid() and m.received_at is null and coalesce(s.phone, sp.phone) is not null
     order by m.delivered_at;
end $$;

revoke execute on function public.add_order_cash() from anon, authenticated, public;
revoke execute on function public.shop_cash(), public.shop_receive_cash(uuid[]), public.courier_cash() from anon, public;
grant execute on function public.shop_cash(), public.shop_receive_cash(uuid[]), public.courier_cash() to authenticated;
