-- Two orders of one customer (same shop, same phone) travel together:
--  1. While the courier holding the first has not picked it up, the second goes to them too.
--     Accepting one of two waiting orders brings the other. After the pickup, a new one is an ordinary order.
--     A courier who is off shift, without today's fees or with ten orders in hand is left alone.
--  2. Orders accepted this way share a group_id. The courier sees one card and takes one payment.
--  3. One photo of one transfer can cover the group. Relay is asked for the total, and accepts what it
--     accepted before, applied to the group: the orders' value, or their value with their delivery fees.

insert into public.app_settings (key, value) values ('join_same_customer', '1') on conflict (key) do nothing;

alter table public.orders add column group_id uuid;
grant select (group_id) on public.orders to authenticated;
create index orders_group_idx on public.orders (group_id) where group_id is not null;
-- The other orders that this photo's money is for. The photo is filed under order_id.
alter table public.order_transfers add column covers uuid[] not null default '{}';
create index order_transfers_covers_idx on public.order_transfers using gin (covers);

-- ------------------------------------------------------ who it goes to
create function public.can_take_another(p_courier uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  -- Locked, as accept_order does: against the end of the shift, and so that orders are counted one by one.
  perform 1 from public.couriers where id = p_courier and status = 'approved' and is_available for no key update;
  return found and public.courier_has_day_pass(p_courier)
     and (select count(*) from public.orders where courier_id = p_courier and status in ('accepted', 'picked_up')) < 10;
end $$;

-- Before a new order is written: who holds one for this customer and has not picked it up. The answer is
-- kept for this transaction, so that no other courier is told of the order.
create function public.find_same_courier(p_shop uuid, p_phone text) returns void
language plpgsql security definer set search_path = '' as $$
declare v record;
begin
  perform set_config('mashaweer.joining', '', true);
  if public.setting_int('join_same_customer') is distinct from 1 or coalesce(p_phone, '') !~ '^\+[0-9]{10,15}$' then return; end if;
  select o.id, o.courier_id into v
    from public.orders o join public.order_contacts c on c.order_id = o.id
   where o.shop_id = p_shop and o.status = 'accepted' and c.customer_phone = p_phone
   order by o.accepted_at limit 1;
  if not found or not public.can_take_another(v.courier_id) then return; end if;
  -- Still not picked up, and it stays so until the new one is theirs.
  perform 1 from public.orders where id = v.id and courier_id = v.courier_id and status = 'accepted' for update;
  if found then perform set_config('mashaweer.joining', v.courier_id::text, true); end if;
end $$;

create function public.give_to_same_courier(p_order uuid, p_courier uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_order public.orders; v_before text := coalesce(current_setting('mashaweer.joining', true), '');
begin
  -- Its own notice below says what happened, not "the admin gave you an order".
  perform set_config('mashaweer.joining', p_courier::text, true);
  update public.orders set status = 'accepted', courier_id = p_courier, accepted_at = now()
   where id = p_order and status = 'requested'
  returning * into v_order;
  if found then
    perform public.send_push(public.user_push_tokens(p_courier), 'أوردر تاني لنفس العميل',
      'من ' || (select name from public.shops where id = v_order.shop_id) || '. استلمه مع الأول.',
      jsonb_build_object('order_id', v_order.id, 'status', 'accepted', 'event', 'assigned',
        'accepted', floor(extract(epoch from v_order.accepted_at))::bigint, 'ttl', 600));
  end if;
  perform set_config('mashaweer.joining', v_before, true);
end $$;

-- After a new order and its contact are written.
create function public.join_same_courier(p_order uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_courier uuid := nullif(current_setting('mashaweer.joining', true), '')::uuid;
begin
  if v_courier is null then return; end if;
  perform public.give_to_same_courier(p_order, v_courier);
  perform set_config('mashaweer.joining', '', true);
end $$;

-- Changed in the functions as they stand. Text that is not found stops the migration.
do $$
declare v_old text; v_new text;
begin
  select pg_get_functiondef(p.oid) into strict v_old from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'create_order';
  v_new := regexp_replace(v_old, '(\n\s*insert into public\.orders \()',
    E'\n  perform public.find_same_courier(v_shop.id, left(p_customer_phone, 30));\\1');
  v_new := regexp_replace(v_new, '\n\s*return v_order;\s*\nend',
    E'\n  perform public.join_same_courier(v_order.id);\n  select * into v_order from public.orders where id = v_order.id;\n  return v_order;\nend');
  if position('find_same_courier' in v_new) = 0 or position('join_same_courier' in v_new) = 0 then
    raise exception 'nothing to change in create_order';
  end if;
  execute v_new;

  select pg_get_functiondef('public.notify_order_change()'::regprocedure) into v_old;
  v_new := replace(v_old, $a$if tg_op = 'INSERT' then$a$,
    $b$if tg_op = 'INSERT' then
    if coalesce(current_setting('mashaweer.joining', true), '') <> '' then return new; end if;$b$);
  v_new := replace(v_new, $a$if new.courier_id is distinct from auth.uid() then$a$,
    $b$if new.courier_id is distinct from auth.uid() and coalesce(current_setting('mashaweer.joining', true), '') = '' then$b$);
  if position($a$return new; end if;$a$ in v_new) = 0 or position($a$auth.uid() and coalesce$a$ in v_new) = 0 then
    raise exception 'nothing to change in notify_order_change';
  end if;
  execute v_new;
end $$;

-- ------------------------------------------------------ the group
create function public.group_same_customer() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_phone text; v_group uuid; v record;
begin
  if public.setting_int('join_same_customer') is distinct from 1 then return null; end if;
  select customer_phone into v_phone from public.order_contacts where order_id = new.id;
  if coalesce(v_phone, '') !~ '^\+[0-9]{10,15}$' then return null; end if;

  -- With the ones for this customer that they have not picked up yet.
  select coalesce((array_agg(o.group_id) filter (where o.group_id is not null))[1], new.id) into v_group
    from public.orders o join public.order_contacts c on c.order_id = o.id
   where o.shop_id = new.shop_id and o.courier_id = new.courier_id and o.status = 'accepted'
     and c.customer_phone = v_phone and o.id <> new.id
  having count(*) > 0;
  if v_group is not null then
    update public.orders o set group_id = v_group
      from public.order_contacts c
     where c.order_id = o.id and o.shop_id = new.shop_id and o.courier_id = new.courier_id and o.status = 'accepted'
       and c.customer_phone = v_phone and o.group_id is distinct from v_group;
  end if;

  -- And the ones still waiting come along. One that another courier is taking right now stays theirs.
  for v in
    select o.id from public.orders o join public.order_contacts c on c.order_id = o.id
     where o.shop_id = new.shop_id and o.status = 'requested' and c.customer_phone = v_phone
     order by o.requested_at
       for update of o skip locked
  loop
    exit when not public.can_take_another(new.courier_id);
    perform public.give_to_same_courier(v.id, new.courier_id);
  end loop;
  return null;
end $$;
-- Named to run after orders_notify.
create trigger orders_same_customer after update of status on public.orders
  for each row when (old.status = 'requested' and new.status = 'accepted')
  execute function public.group_same_customer();

-- Cancelled or moved to another courier: it leaves the group, and a shared photo no longer counts it.
create function public.leave_group() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.orders set group_id = null where id = new.id;
  update public.orders set group_id = null
   where group_id = old.group_id and (select count(*) from public.orders where group_id = old.group_id) = 1;
  delete from public.order_transfers where order_id = new.id and covers <> '{}' and state <> 'confirmed';
  update public.order_transfers set covers = array_remove(covers, new.id) where new.id = any (covers) and state <> 'confirmed';
  return null;
end $$;
create trigger orders_leave_group after update of status, courier_id on public.orders
  for each row when (old.group_id is not null and old.status <> 'delivered'
    and (new.status in ('cancelled', 'requested') or new.courier_id is distinct from old.courier_id))
  execute function public.leave_group();

-- The courier's orders in hand that belong together.
create function public.courier_groups() returns table (order_id uuid, group_id uuid)
language sql stable security definer set search_path = '' as $$
  select o.id, o.group_id from public.orders o
   where o.courier_id = auth.uid() and o.status in ('accepted', 'picked_up') and o.group_id is not null
$$;

-- ------------------------------------------------------ one photo for the group
-- The photo that covers an order is its own, or the one of another order in its group.
create function public.transfer_total(p_order uuid, p_with_fees boolean default false) returns numeric
language sql stable security definer set search_path = '' as $$
  select sum(o.order_value_egp + case when p_with_fees then o.delivery_fee_egp else 0 end)
    from public.order_transfers t join public.orders o on o.id = t.order_id or o.id = any (t.covers)
   where t.order_id = p_order and o.status <> 'cancelled'
$$;

create or replace function public.awaits_transfer(p_order uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.orders o
     where o.id = p_order and o.courier_id = auth.uid() and o.order_value_egp > 0 and o.paid_by is distinct from 'cash'
       and (o.status = 'picked_up'
            or exists (select 1 from public.order_cash m where m.order_id = o.id and m.received_at is null))
       and not exists (select 1 from public.order_transfers t
                        where (t.order_id = o.id or o.id = any (t.covers)) and t.state = 'confirmed'))
$$;

-- p_together: the photo is of one transfer for all of the group that is out with this courier.
-- An app that is not updated yet does not send it, and each order has its own photo as before.
-- A photo taken again stays for every order the one before it was for, also after they are delivered.
drop function public.attach_order_transfer(uuid);
create function public.attach_order_transfer(p_order uuid, p_together boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare v_order public.orders; v_covers uuid[] := '{}'; v_was uuid[]; v_all uuid[];
begin
  select * into v_order from public.orders where id = p_order and courier_id = auth.uid();
  if not found then raise exception 'order_not_found' using errcode = 'P0002'; end if;
  select coalesce(array_agg(u.id), '{}') into v_was
    from public.order_transfers t cross join lateral unnest(array_prepend(t.order_id, t.covers)) u(id)
   where (t.order_id = p_order or p_order = any (t.covers)) and t.state <> 'confirmed' and u.id <> p_order;
  -- All of them, always in the same order.
  perform 1 from public.orders
   where id = p_order or id = any (v_was) or (p_together and group_id = v_order.group_id) order by id for update;
  select * into v_order from public.orders where id = p_order and courier_id = auth.uid();
  if not found or not public.awaits_transfer(p_order) then raise exception 'order_not_found' using errcode = 'P0002'; end if;
  if not exists (select 1 from storage.objects where bucket_id = 'order-receipts' and name = p_order::text || '/transfer') then
    raise exception 'invalid_document' using errcode = 'P0001';
  end if;
  select coalesce(array_agg(o.id order by o.id), '{}') into v_covers
    from public.orders o
   where o.id <> p_order and o.courier_id = auth.uid()
     and (o.id = any (v_was)
          or (p_together and v_order.status = 'picked_up' and o.group_id = v_order.group_id and o.status = 'picked_up'))
     and public.awaits_transfer(o.id);
  v_all := array_prepend(p_order, v_covers);
  -- This photo takes the place of any other that was for one of these.
  delete from public.order_transfers where order_id = any (v_covers) and state <> 'confirmed';
  update public.order_transfers t
     set covers = array(select unnest(t.covers) except select unnest(v_all)), state = 'waiting', sent_at = clock_timestamp(),
         amount_found = null, taken_at = null
   where t.order_id <> p_order and t.covers && v_all and t.state <> 'confirmed';
  insert into public.order_transfers (order_id, covers) values (p_order, v_covers)
  on conflict (order_id) do update
    set covers = excluded.covers, sent_at = clock_timestamp(), state = 'waiting', amount_found = null, taken_at = null;
  perform public.send_push(public.shop_push_tokens(v_order.shop_id), 'العميل حوّل الفلوس',
    'الطيار بعت صورة تحويل ' || trim_scale(public.transfer_total(p_order))::text || ' جنيه. راجع حسابك وأكّد.',
    jsonb_build_object('cash', true));
end $$;

-- One customer pays one way: the choice is for all of the group that is out.
create or replace function public.set_order_payment(p_order uuid, p_method text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_order public.orders; v_all uuid[];
begin
  select * into v_order from public.orders
   where id = p_order and courier_id = auth.uid() and status = 'picked_up' and order_value_egp > 0;
  if not found then raise exception 'order_not_found' using errcode = 'P0002'; end if;
  select array_agg(o.id order by o.id) into v_all from public.orders o
   where o.id = p_order or (o.group_id = v_order.group_id and o.courier_id = auth.uid()
                            and o.status = 'picked_up' and o.order_value_egp > 0);
  perform 1 from public.orders where id = any (v_all) order by id for update;
  if not exists (select 1 from public.orders where id = p_order and courier_id = auth.uid() and status = 'picked_up') then
    raise exception 'order_not_found' using errcode = 'P0002';
  end if;
  if not exists (select 1 from public.orders where id = any (v_all) and paid_by is distinct from p_method) then return; end if;
  if not exists (select 1 from public.shops where id = v_order.shop_id and p_method = any (accepts)) then
    raise exception 'payment_method_off' using errcode = 'P0001';
  end if;
  if p_method = 'cash' then
    if exists (select 1 from public.order_transfers where (order_id = any (v_all) or covers && v_all) and state = 'confirmed') then
      raise exception 'transfer_confirmed' using errcode = 'P0001';
    end if;
    delete from public.order_transfers where order_id = any (v_all) or covers && v_all;
  end if;
  update public.orders set paid_by = p_method where id = any (v_all);
end $$;

create or replace function public.courier_payments()
returns table (order_id uuid, accepts text[], paid_by text, transfer_state text)
language sql stable security definer set search_path = '' as $$
  select o.id, s.accepts, o.paid_by, t.state
    from public.orders o
    join public.shops s on s.id = o.shop_id
    left join public.order_transfers t on t.order_id = o.id or o.id = any (t.covers)
   where o.courier_id = auth.uid() and o.status in ('accepted', 'picked_up') and o.order_value_egp > 0
$$;

create or replace function public.shop_refuse_transfer(p_order uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_courier uuid;
begin
  update public.order_transfers t set state = 'refused'
    from public.order_cash m
   where (t.order_id = p_order or p_order = any (t.covers)) and m.order_id = p_order and m.shop_id = public.my_shop_id()
     and m.received_at is null and t.state not in ('confirmed', 'refused')
  returning m.courier_id into v_courier;
  if not found then raise exception 'order_not_found' using errcode = 'P0002'; end if;
  perform public.send_push(public.user_push_tokens(v_courier), 'التحويل ما وصلش',
    'المحل ما لقاش الفلوس في حسابه. كلّم المحل أو العميل.', jsonb_build_object('cash', true));
end $$;

-- As before, plus: saying yes to one order of a shared photo is saying yes to all of its delivered ones.
create or replace function public.shop_receive_cash(p_orders uuid[]) returns numeric
language plpgsql security definer set search_path = '' as $$
declare v_shop uuid := public.my_shop_id(); v_total numeric := 0; v record; v_all uuid[];
begin
  if v_shop is null then raise exception 'not_a_shop_account' using errcode = '42501'; end if;
  if coalesce(cardinality(p_orders), 0) = 0
     or exists (select 1 from unnest(p_orders) u (id)
                 where not exists (select 1 from public.order_cash m where m.order_id = u.id and m.shop_id = v_shop)) then
    raise exception 'order_not_found' using errcode = 'P0002';
  end if;
  select array(
    select unnest(p_orders)
    union
    select m.order_id from public.order_transfers t
      join public.order_cash m on (m.order_id = t.order_id or m.order_id = any (t.covers)) and m.shop_id = v_shop
     where t.covers <> '{}' and t.state <> 'refused' and (t.order_id = any (p_orders) or t.covers && p_orders)
  ) into v_all;
  for v in
    with got as (
      update public.order_cash set received_at = now(), received_by = auth.uid(), received_via = 'shop'
       where order_id = any (v_all) and received_at is null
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

create or replace function public.add_order_cash() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_sure boolean := exists (select 1 from public.order_transfers
                                   where (order_id = new.id or new.id = any (covers)) and state = 'confirmed');
begin
  insert into public.order_cash (order_id, shop_id, courier_id, amount_egp, delivered_at, received_at, received_via)
  values (new.id, new.shop_id, new.courier_id, new.order_value_egp, coalesce(new.delivered_at, now()),
          case when v_sure then now() end, case when v_sure then 'relay' end)
  on conflict (order_id) do nothing;
  return null;
end $$;

-- ------------------------------------------------------ Relay
create or replace function public.relay_transfers(p_key text) returns table (id uuid, amount_egp numeric, sent_at timestamptz)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare v_shop uuid;
begin
  if public.is_admin_relay(p_key) then
    update public.admin_relay set seen_at = now() where only_row and (seen_at is null or seen_at < now() - interval '30 seconds');
    return query
      with next as (
        select t.id from public.fee_transfers t
         where t.state = 'waiting' and (t.taken_at is null or t.taken_at < now() - interval '10 minutes')
         order by t.sent_at limit 10 for update skip locked)
      update public.fee_transfers t set taken_at = now() from next where t.id = next.id
      returning t.id, t.amount_egp, t.sent_at;
    return;
  end if;
  v_shop := public.relay_shop(p_key);
  update public.shop_relays set seen_at = now()
   where shop_id = v_shop and (seen_at is null or seen_at < now() - interval '30 seconds');
  return query
    with next as (
      select t.order_id, public.transfer_total(t.order_id) as total
        from public.order_transfers t join public.orders o on o.id = t.order_id
       where o.shop_id = v_shop and o.status <> 'cancelled' and t.state = 'waiting'
         and (t.taken_at is null or t.taken_at < now() - interval '10 minutes')
         and not exists (select 1 from public.order_cash m
                          where (m.order_id = t.order_id or m.order_id = any (t.covers)) and m.received_at is not null)
       order by t.sent_at limit 10 for update of t skip locked)
    update public.order_transfers t set taken_at = now() from next where t.order_id = next.order_id
    returning t.order_id, next.total, t.sent_at;
end $$;

create or replace function public.relay_transfer_result(p_key text, p_id uuid, p_sent_at timestamptz, p_state text, p_amount numeric default null) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_shop uuid;
  v_transfer public.order_transfers; v_state text := p_state; v_courier uuid; v_all uuid[];
begin
  if p_state is null or p_state not in ('checking', 'confirmed', 'no_sms', 'mismatch', 'duplicate') then
    raise exception 'invalid_transfer_state' using errcode = 'P0001';
  end if;
  -- With the admin's key it is about a courier's fee, as before.
  if public.is_admin_relay(p_key) then return public.relay_fee_result(p_id, p_sent_at, p_state, p_amount); end if;
  v_shop := public.relay_shop(p_key);
  if not exists (select 1 from public.orders where id = p_id and shop_id = v_shop) then
    raise exception 'order_not_found' using errcode = 'P0002';
  end if;
  -- The orders first, as everywhere: a delivery may be written at the same moment.
  select array_prepend(p_id, covers) into v_all from public.order_transfers where order_id = p_id;
  perform 1 from public.orders where id = any (v_all) order by id for update;
  select * into v_transfer from public.order_transfers where order_id = p_id for update;
  if not found then raise exception 'order_not_found' using errcode = 'P0002'; end if;
  if v_transfer.sent_at <> p_sent_at or v_transfer.state in ('confirmed', 'refused') then return v_transfer.state; end if;
  if v_state = 'confirmed' and (p_amount in (public.transfer_total(p_id), public.transfer_total(p_id, true))) is not true then
    v_state := 'mismatch';
  end if;
  update public.order_transfers set state = v_state, amount_found = p_amount, taken_at = coalesce(taken_at, now()) where order_id = p_id;
  if v_state = 'confirmed' then
    with got as (
      update public.order_cash set received_at = now(), received_via = 'relay'
       where order_id = any (array_prepend(p_id, v_transfer.covers)) and received_at is null
      returning courier_id)
    select courier_id into v_courier from got limit 1;
    if v_courier is not null then
      perform public.send_push(public.user_push_tokens(v_courier), 'التحويل اتأكد',
        'فلوس الأوردر وصلت المحل، ومش مطلوب منك حاجة.', jsonb_build_object('cash', true));
    end if;
  end if;
  return v_state;
end $$;

-- ------------------------------------------------------ the lists
-- As before, plus: which photo covers the order, so that the shop sees one line with the total.
drop function public.shop_cash();
create function public.shop_cash()
returns table (
  order_id uuid, courier_id uuid, courier_name text, courier_phone text, dropoff_address text,
  amount_egp numeric, delivered_at timestamptz, received_at timestamptz, received_by_name text, received_by_me boolean,
  received_via text, transfer_state text, paid_by text, transfer_id uuid
)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare v_shop uuid := public.my_shop_id();
begin
  if v_shop is null then raise exception 'not_a_shop_account' using errcode = '42501'; end if;
  return query
    select m.order_id, m.courier_id, nullif(trim(cp.full_name), ''), cp.phone, o.dropoff_address,
           m.amount_egp, m.delivered_at, m.received_at, nullif(trim(rp.full_name), ''),
           m.received_by is not distinct from auth.uid(), m.received_via, t.state, o.paid_by, t.order_id
      from public.order_cash m
      join public.orders o on o.id = m.order_id
      join public.profiles cp on cp.id = m.courier_id
      left join public.profiles rp on rp.id = m.received_by
      left join public.order_transfers t on t.order_id = m.order_id or m.order_id = any (t.covers)
     where m.shop_id = v_shop and (m.received_at is null or m.received_at > now() - interval '7 days')
     order by m.received_at desc nulls first, m.delivered_at;
end $$;
revoke execute on function public.shop_cash() from anon, public;
grant execute on function public.shop_cash() to authenticated;

create or replace function public.courier_cash()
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
      left join public.order_transfers t on t.order_id = m.order_id or m.order_id = any (t.covers)
     where m.courier_id = auth.uid() and m.received_at is null and coalesce(s.phone, sp.phone) is not null
     order by m.delivered_at;
end $$;

-- The lists that show a photo show the money it is for.
do $$
declare v_name text; v_old text; v_new text;
begin
  foreach v_name in array array['shop_transfers', 'admin_shop_transfers'] loop
    select pg_get_functiondef(p.oid) into strict v_old from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = v_name;
    v_new := replace(v_old, 'o.order_value_egp, t.sent_at', 'public.transfer_total(t.order_id), t.sent_at');
    v_new := replace(v_new, E'o.order_value_egp,\n           t.sent_at', E'public.transfer_total(t.order_id),\n           t.sent_at');
    if v_new = v_old then raise exception 'nothing to change in %', v_name; end if;
    execute v_new;
  end loop;

  select pg_get_functiondef('public.admin_courier_cash(uuid)'::regprocedure) into v_old;
  v_new := replace(v_old, 'left join public.order_transfers t on t.order_id = m.order_id',
    'left join public.order_transfers t on t.order_id = m.order_id or m.order_id = any (t.covers)');
  if v_new = v_old then raise exception 'nothing to change in admin_courier_cash'; end if;
  execute v_new;
end $$;

-- ------------------------------------------------------ privileges
revoke execute on function
  public.can_take_another(uuid), public.find_same_courier(uuid, text), public.give_to_same_courier(uuid, uuid),
  public.join_same_courier(uuid), public.group_same_customer(), public.leave_group(), public.courier_groups(),
  public.transfer_total(uuid, boolean), public.attach_order_transfer(uuid, boolean)
from anon, authenticated, public;
grant execute on function public.courier_groups(), public.attach_order_transfer(uuid, boolean) to authenticated;
