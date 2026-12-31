-- A restaurant's order that was late by the courier's own time (see the courier's terms). Their time is
-- from accepting it until they reach the restaurant, plus from picking it up until handing it over: the
-- wait for the food isn't counted. Over 'late_restaurant_min' (35), a share of that order's delivery fee is
-- added to what they hand the restaurant. During the first month it is a warning only. Every late order
-- is written here, the courier is told, and the admin sees it. It is apart from order_cash, so nothing
-- that matches a customer's transfer to an order changes, and it doesn't hold the courier's shift.

-- Warning only until a month after this goes live. A date, by Cairo's calendar.
insert into public.app_settings (key, value)
values ('late_restaurant_warn_until', to_jsonb(((now() at time zone 'Africa/Cairo')::date + interval '1 month')::date))
on conflict (key) do nothing;

create table public.late_cuts (
  order_id uuid primary key references public.orders (id) on delete cascade,
  shop_id uuid not null references public.shops (id),
  courier_id uuid not null references public.couriers (id),
  -- The courier's own minutes, and whether their arrival at the restaurant was known.
  minutes integer not null,
  arrival_known boolean not null,
  -- What is owed; in the warning month, what would have been.
  amount_egp numeric(10,2) not null check (amount_egp >= 0),
  warning boolean not null,
  delivered_at timestamptz not null,
  received_at timestamptz,
  received_by uuid references public.profiles (id)
);
create index late_cuts_shop_idx on public.late_cuts (shop_id, received_at);
create index late_cuts_courier_out_idx on public.late_cuts (courier_id) where received_at is null;
create index late_cuts_at_idx on public.late_cuts (delivered_at);
-- Read and written only through the functions below.
revoke all on public.late_cuts from anon, authenticated;
alter table public.late_cuts enable row level security;

-- Arrival is the first place their phone sent, after accepting, within 150 m of the restaurant's pin. With
-- none (no signal, location off, a pin in the wrong place), only pickup to hand-over is counted, which is
-- in the courier's favour. Only the courier's own hand-over counts: when the admin closes an order, the
-- time is the admin's. The share and the minutes are the ones the courier agreed to, or today's where
-- those are kinder; with no agreement, or with no minutes set, nothing. The 40 minutes that limit a trip
-- still count from the restaurant's request.
create function public.add_late_cut() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_pct integer;
  v_min integer;
  v_shop public.shops;
  v_done timestamptz := coalesce(new.delivered_at, now());
  v_arrived timestamptz;
  v_time interval;
  v_minutes integer;
  v_amount numeric;
  v_warning boolean;
begin
  if auth.uid() is distinct from new.courier_id or new.picked_up_at is null then return null; end if;
  select * into v_shop from public.shops where id = new.shop_id and is_restaurant;
  if not found then return null; end if;
  select least(terms_cut_pct, public.setting_int('late_restaurant_cut_pct')),
         greatest(terms_late_min, public.setting_int('late_restaurant_min'))
    into v_pct, v_min
    from public.couriers
   where id = new.courier_id and terms_cut_pct is not null and terms_late_min > 0
     and public.setting_int('late_restaurant_min') > 0;
  if not found then return null; end if;

  select min(p.recorded_at) into v_arrived from public.location_pings p
   where p.order_id = new.id and p.courier_id = new.courier_id
     and p.recorded_at >= new.accepted_at and p.recorded_at <= new.picked_up_at
     and extensions.st_dwithin(p.location, v_shop.location, 150);
  v_time := coalesce(v_arrived - new.accepted_at, interval '0') + (v_done - new.picked_up_at);
  if v_time <= make_interval(mins => v_min) then return null; end if;
  v_minutes := ceil(extract(epoch from v_time) / 60.0);
  v_amount := coalesce(round(new.delivery_fee_egp * v_pct / 100.0, 2), 0);
  v_warning := coalesce((v_done at time zone 'Africa/Cairo')::date
    < (select (value #>> '{}')::date from public.app_settings where key = 'late_restaurant_warn_until'), false);
  if v_amount <= 0 and not v_warning then return null; end if;

  insert into public.late_cuts (order_id, shop_id, courier_id, minutes, arrival_known, amount_egp, warning, delivered_at)
  values (new.id, new.shop_id, new.courier_id, v_minutes, v_arrived is not null, v_amount, v_warning, v_done)
  on conflict (order_id) do nothing;
  if found then
    perform public.send_push(public.user_push_tokens(new.courier_id),
      case when v_warning then 'تحذير تأخير' else 'خصم تأخير' end,
      'أوردر ' || v_shop.name || ' أخد من وقتك ' || v_minutes || ' دقيقة. ' ||
        case when v_warning then 'ده تحذير من غير خصم.'
             else 'اتزوّد ' || trim_scale(v_amount)::text || ' جنيه على اللي بتسلّمه للمطعم.' end,
      jsonb_build_object('cash', true));
  end if;
  return null;
end $$;
create trigger orders_late_cut after update of status on public.orders for each row
  when (new.status = 'delivered' and old.status is distinct from new.status and new.courier_id is not null)
  execute function public.add_late_cut();

-- The late restaurant orders of the last 30 days, warnings too.
create function public.admin_late_orders()
returns table (
  order_id uuid, courier_id uuid, courier_name text, shop_name text, minutes integer, arrival_known boolean,
  amount_egp numeric, warning boolean, delivered_at timestamptz, received_at timestamptz
)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if not public.is_admin() then raise exception 'admin_only' using errcode = '42501'; end if;
  return query
    select c.order_id, c.courier_id, nullif(trim(p.full_name), ''), s.name, c.minutes, c.arrival_known,
           c.amount_egp, c.warning, c.delivered_at, c.received_at
      from public.late_cuts c
      join public.shops s on s.id = c.shop_id
      join public.profiles p on p.id = c.courier_id
     where c.delivered_at > now() - interval '30 days'
     order by c.delivered_at desc;
end $$;

-- What couriers still owe this restaurant for late orders, and what it received in the last week.
create function public.shop_late_cuts()
returns table (
  order_id uuid, courier_id uuid, courier_name text, courier_phone text, dropoff_address text,
  amount_egp numeric, delivered_at timestamptz, received_at timestamptz
)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare v_shop uuid := public.my_shop_id();
begin
  if v_shop is null then raise exception 'not_a_shop_account' using errcode = '42501'; end if;
  return query
    select c.order_id, c.courier_id, nullif(trim(p.full_name), ''), p.phone, o.dropoff_address,
           c.amount_egp, c.delivered_at, c.received_at
      from public.late_cuts c
      join public.orders o on o.id = c.order_id
      join public.profiles p on p.id = c.courier_id
     where c.shop_id = v_shop and not c.warning and (c.received_at is null or c.received_at > now() - interval '7 days')
     order by c.received_at desc nulls first, c.delivered_at;
end $$;

-- The restaurant has the money of these. Returns how much was not confirmed before, as shop_receive_cash does.
create function public.shop_receive_late_cuts(p_orders uuid[]) returns numeric
language plpgsql security definer set search_path = '' as $$
declare v_shop uuid := public.my_shop_id(); v_total numeric := 0; v record;
begin
  if v_shop is null then raise exception 'not_a_shop_account' using errcode = '42501'; end if;
  if coalesce(cardinality(p_orders), 0) = 0
     or exists (select 1 from unnest(p_orders) u (id)
                 where not exists (select 1 from public.late_cuts c where c.order_id = u.id and c.shop_id = v_shop and not c.warning)) then
    raise exception 'order_not_found' using errcode = 'P0002';
  end if;
  for v in
    with got as (
      update public.late_cuts set received_at = now(), received_by = auth.uid()
       where order_id = any (p_orders) and received_at is null
      returning courier_id, amount_egp)
    select g.courier_id, sum(g.amount_egp) as amount from got g group by g.courier_id
  loop
    v_total := v_total + v.amount;
    perform public.send_push(public.user_push_tokens(v.courier_id), 'المطعم استلم خصم التأخير',
      (select name from public.shops where id = v_shop) || ' أكّد استلام ' || trim_scale(v.amount)::text || ' جنيه منك.',
      jsonb_build_object('cash', true));
  end loop;
  return v_total;
end $$;

-- What the courier owes restaurants for late orders. An erased shop (no number left) is owed nothing.
create function public.courier_late_cuts()
returns table (order_id uuid, shop_id uuid, shop_name text, shop_phone text, amount_egp numeric, delivered_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if not exists (select 1 from public.couriers where id = auth.uid()) then
    raise exception 'not_a_courier_account' using errcode = '42501';
  end if;
  return query
    select c.order_id, c.shop_id, s.name, coalesce(s.phone, sp.phone), c.amount_egp, c.delivered_at
      from public.late_cuts c
      join public.shops s on s.id = c.shop_id
      join public.profiles sp on sp.id = s.owner_id
     where c.courier_id = auth.uid() and not c.warning and c.received_at is null and coalesce(s.phone, sp.phone) is not null
     order by c.delivered_at;
end $$;

revoke execute on function public.add_late_cut() from anon, authenticated, public;
revoke execute on function public.admin_late_orders(), public.shop_late_cuts(), public.shop_receive_late_cuts(uuid[]), public.courier_late_cuts() from anon, public;
grant execute on function public.admin_late_orders(), public.shop_late_cuts(), public.shop_receive_late_cuts(uuid[]), public.courier_late_cuts() to authenticated;
