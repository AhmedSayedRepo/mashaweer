-- How a customer may pay: the shop's owner chooses, and the courier says at the door which it was.
-- Cash always works. With it the shop takes a wallet, InstaPay or both; both is how it was before this.
-- An app that is not updated yet sends no method, and works as before.

alter table public.shops add column accepts text[] not null default '{cash,wallet,instapay}'
  check (accepts in ('{cash,wallet,instapay}', '{cash,wallet}', '{cash,instapay}'));
-- Empty: nobody said. The shop's value only, not the delivery fee.
alter table public.orders add column paid_by text check (paid_by in ('cash', 'wallet', 'instapay'));
grant select (paid_by) on public.orders to authenticated;

create function public.set_shop_accepts(p_accepts text[]) returns text[]
language plpgsql security definer set search_path = '' as $$
declare v_shop uuid := public.my_owned_shop();
begin
  if (p_accepts in ('{cash,wallet,instapay}', '{cash,wallet}', '{cash,instapay}')) is not true then
    raise exception 'invalid_payment_methods' using errcode = 'P0001';
  end if;
  update public.shops set accepts = p_accepts where id = v_shop;
  return p_accepts;
end $$;

-- The orders in the courier's hands: what each shop takes, what was chosen, and the photo's state.
create function public.courier_payments()
returns table (order_id uuid, accepts text[], paid_by text, transfer_state text)
language sql stable security definer set search_path = '' as $$
  select o.id, s.accepts, o.paid_by, t.state
    from public.orders o
    join public.shops s on s.id = o.shop_id
    left join public.order_transfers t on t.order_id = o.id
   where o.courier_id = auth.uid() and o.status in ('accepted', 'picked_up') and o.order_value_egp > 0
$$;

-- Until the order is delivered the courier can change it. Cash after a photo drops the transfer, unless
-- it was confirmed: that money is in the shop's account.
create function public.set_order_payment(p_order uuid, p_method text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_order public.orders;
begin
  select * into v_order from public.orders
   where id = p_order and courier_id = auth.uid() and status = 'picked_up' and order_value_egp > 0 for update;
  if not found then raise exception 'order_not_found' using errcode = 'P0002'; end if;
  if v_order.paid_by is not distinct from p_method then return; end if;
  if not exists (select 1 from public.shops where id = v_order.shop_id and p_method = any (accepts)) then
    raise exception 'payment_method_off' using errcode = 'P0001';
  end if;
  if p_method = 'cash' then
    if exists (select 1 from public.order_transfers where order_id = p_order and state = 'confirmed') then
      raise exception 'transfer_confirmed' using errcode = 'P0001';
    end if;
    delete from public.order_transfers where order_id = p_order;
  end if;
  update public.orders set paid_by = p_method where id = p_order;
end $$;

-- As before, plus: money that was paid in cash has no transfer to photograph.
create or replace function public.awaits_transfer(p_order uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.orders o
     where o.id = p_order and o.courier_id = auth.uid() and o.order_value_egp > 0 and o.paid_by is distinct from 'cash'
       and (o.status = 'picked_up'
            or exists (select 1 from public.order_cash m where m.order_id = o.id and m.received_at is null))
       and not exists (select 1 from public.order_transfers t where t.order_id = o.id and t.state = 'confirmed'))
$$;

-- As before, plus how the customer paid.
drop function public.shop_cash();
create function public.shop_cash()
returns table (
  order_id uuid, courier_id uuid, courier_name text, courier_phone text, dropoff_address text,
  amount_egp numeric, delivered_at timestamptz, received_at timestamptz, received_by_name text, received_by_me boolean,
  received_via text, transfer_state text, paid_by text
)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare v_shop uuid := public.my_shop_id();
begin
  if v_shop is null then raise exception 'not_a_shop_account' using errcode = '42501'; end if;
  return query
    select m.order_id, m.courier_id, nullif(trim(cp.full_name), ''), cp.phone, o.dropoff_address,
           m.amount_egp, m.delivered_at, m.received_at, nullif(trim(rp.full_name), ''),
           m.received_by is not distinct from auth.uid(), m.received_via, t.state, o.paid_by
      from public.order_cash m
      join public.orders o on o.id = m.order_id
      join public.profiles cp on cp.id = m.courier_id
      left join public.profiles rp on rp.id = m.received_by
      left join public.order_transfers t on t.order_id = m.order_id
     where m.shop_id = v_shop and (m.received_at is null or m.received_at > now() - interval '7 days')
     order by m.received_at desc nulls first, m.delivered_at;
end $$;

drop function public.courier_cash();
create function public.courier_cash()
returns table (
  order_id uuid, shop_id uuid, shop_name text, shop_phone text, dropoff_address text, amount_egp numeric,
  delivered_at timestamptz, transfer_state text, paid_by text
)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if not exists (select 1 from public.couriers where id = auth.uid()) then
    raise exception 'not_a_courier_account' using errcode = '42501';
  end if;
  return query
    select m.order_id, m.shop_id, s.name, coalesce(s.phone, sp.phone), o.dropoff_address, m.amount_egp, m.delivered_at, t.state, o.paid_by
      from public.order_cash m
      join public.orders o on o.id = m.order_id
      join public.shops s on s.id = m.shop_id
      join public.profiles sp on sp.id = s.owner_id
      left join public.order_transfers t on t.order_id = m.order_id
     where m.courier_id = auth.uid() and m.received_at is null and coalesce(s.phone, sp.phone) is not null
     order by m.delivered_at;
end $$;

revoke execute on function
  public.set_shop_accepts(text[]), public.courier_payments(), public.set_order_payment(uuid, text),
  public.shop_cash(), public.courier_cash()
from anon, public;
grant execute on function
  public.set_shop_accepts(text[]), public.courier_payments(), public.set_order_payment(uuid, text),
  public.shop_cash(), public.courier_cash()
to authenticated;
