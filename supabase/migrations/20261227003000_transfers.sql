-- The customer paid by InstaPay or a wallet, straight to the shop. The courier photographs the
-- transfer, and the money is not with them once the shop says it arrived, or once Relay does.
-- Relay (the owner's other product) runs on its own server. It reads the messages of the bank on the
-- shop's phone. It asks for new photos here with the shop's key and brings back whether a message
-- with that money came, so its server opens no door for us. A courier's photo alone confirms nothing.

-- ------------------------------------------------------ the link
-- One Relay per shop. Only the key's SHA-256 is kept.
create table public.shop_relays (
  shop_id uuid primary key references public.shops (id) on delete cascade,
  key_hash text not null unique check (key_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  seen_at timestamptz
);
revoke all on public.shop_relays from anon, authenticated;
alter table public.shop_relays enable row level security;

create function public.my_owned_shop() returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare v_shop uuid := public.my_shop_id();
begin
  if v_shop is null or not public.i_own_shop(v_shop) then raise exception 'not_a_shop_account' using errcode = '42501'; end if;
  return v_shop;
end $$;

-- Shown once. A new key ends the one before.
create function public.make_relay_key() returns text
language plpgsql security definer set search_path = '' as $$
declare v_shop uuid := public.my_owned_shop(); v_key text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  insert into public.shop_relays (shop_id, key_hash) values (v_shop, encode(sha256(convert_to(v_key, 'UTF8')), 'hex'))
  on conflict (shop_id) do update set key_hash = excluded.key_hash, created_at = now(), seen_at = null;
  return v_key;
end $$;

create function public.remove_relay_key() returns void
language sql security definer set search_path = '' as $$
  delete from public.shop_relays where shop_id = public.my_owned_shop()
$$;

-- No row: not linked. seen_at is empty until Relay first calls.
create function public.relay_link() returns table (created_at timestamptz, seen_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select r.created_at, r.seen_at from public.shop_relays r where r.shop_id = public.my_owned_shop()
$$;

-- ------------------------------------------------------ the photo
create table public.order_transfers (
  order_id uuid primary key references public.orders (id) on delete cascade,
  -- When this photo was sent. A new one starts again.
  sent_at timestamptz not null default now(),
  -- waiting: nobody looked. checking: Relay has the photo and no message yet. no_sms: none came.
  -- mismatch: a message came with other money. duplicate: a photo Relay had before. refused: by the shop.
  state text not null default 'waiting'
    check (state in ('waiting', 'checking', 'confirmed', 'no_sms', 'mismatch', 'duplicate', 'refused')),
  amount_found numeric(10,2),
  taken_at timestamptz
);
revoke all on public.order_transfers from anon, authenticated;
grant select on public.order_transfers to authenticated;
alter table public.order_transfers enable row level security;
create policy order_transfers_of_the_order on public.order_transfers for select to authenticated
  using ((select public.is_admin()) or exists (
    select 1 from public.orders o where o.id = order_id and (o.courier_id = auth.uid() or o.shop_id = public.my_shop_id())));

-- The courier has the order, or delivered it and its money is still open.
create function public.awaits_transfer(p_order uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.orders o
     where o.id = p_order and o.courier_id = auth.uid() and o.order_value_egp > 0
       and (o.status = 'picked_up'
            or exists (select 1 from public.order_cash m where m.order_id = o.id and m.received_at is null))
       and not exists (select 1 from public.order_transfers t where t.order_id = o.id and t.state = 'confirmed'))
$$;

-- The file is always <order id>/transfer, beside <order id>/receipt.
create function public.transfer_order(p_name text) returns uuid
language sql immutable set search_path = '' as $$
  select case when p_name ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/transfer$' then left(p_name, 36)::uuid end
$$;
create policy order_transfer_files_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'order-receipts' and public.awaits_transfer(public.transfer_order(name)));
create policy order_transfer_files_update on storage.objects for update to authenticated
  using (bucket_id = 'order-receipts' and public.awaits_transfer(public.transfer_order(name)))
  with check (bucket_id = 'order-receipts' and public.awaits_transfer(public.transfer_order(name)));
create policy order_transfer_files_select on storage.objects for select to authenticated
  using (bucket_id = 'order-receipts' and (
    public.awaits_transfer(public.transfer_order(name))
    or exists (select 1 from public.orders o where o.id = public.transfer_order(name) and o.shop_id = public.my_shop_id())));

-- Called after the upload.
create function public.attach_order_transfer(p_order uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_order public.orders;
begin
  select * into v_order from public.orders where id = p_order and courier_id = auth.uid() for update;
  if not found or not public.awaits_transfer(p_order) then raise exception 'order_not_found' using errcode = 'P0002'; end if;
  if not exists (select 1 from storage.objects where bucket_id = 'order-receipts' and name = p_order::text || '/transfer') then
    raise exception 'invalid_document' using errcode = 'P0001';
  end if;
  insert into public.order_transfers (order_id) values (p_order)
  on conflict (order_id) do update set sent_at = clock_timestamp(), state = 'waiting', amount_found = null, taken_at = null;
  perform public.send_push(public.shop_push_tokens(v_order.shop_id), 'العميل حوّل الفلوس',
    'الطيار بعت صورة تحويل ' || trim_scale(v_order.order_value_egp)::text || ' جنيه. راجع حسابك وأكّد.',
    jsonb_build_object('cash', true));
end $$;

-- The money is not in the shop's account: the order counts as cash with the courier again.
create function public.shop_refuse_transfer(p_order uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_courier uuid;
begin
  update public.order_transfers t set state = 'refused'
    from public.order_cash m
   where t.order_id = p_order and m.order_id = p_order and m.shop_id = public.my_shop_id()
     and m.received_at is null and t.state not in ('confirmed', 'refused')
  returning m.courier_id into v_courier;
  if not found then raise exception 'order_not_found' using errcode = 'P0002'; end if;
  perform public.send_push(public.user_push_tokens(v_courier), 'التحويل ما وصلش',
    'المحل ما لقاش الفلوس في حسابه. كلّم المحل أو العميل.', jsonb_build_object('cash', true));
end $$;

-- ------------------------------------------------------ Relay
create function public.relay_shop(p_key text) returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare v_shop uuid;
begin
  select shop_id into v_shop from public.shop_relays where key_hash = encode(sha256(convert_to(p_key, 'UTF8')), 'hex');
  if v_shop is null then raise exception 'not_a_relay' using errcode = '42501'; end if;
  return v_shop;
end $$;

-- The photos to look at, oldest first. One that Relay took and never answered about is given again.
create function public.relay_transfers(p_key text) returns table (id uuid, amount_egp numeric, sent_at timestamptz)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare v_shop uuid := public.relay_shop(p_key);
begin
  update public.shop_relays set seen_at = now()
   where shop_id = v_shop and (seen_at is null or seen_at < now() - interval '30 seconds');
  return query
    with next as (
      select t.order_id, o.order_value_egp from public.order_transfers t join public.orders o on o.id = t.order_id
       where o.shop_id = v_shop and o.status <> 'cancelled' and t.state = 'waiting'
         and (t.taken_at is null or t.taken_at < now() - interval '10 minutes')
         and not exists (select 1 from public.order_cash m where m.order_id = t.order_id and m.received_at is not null)
       order by t.sent_at limit 10 for update of t skip locked)
    update public.order_transfers t set taken_at = now() from next where t.order_id = next.order_id
    returning t.order_id, next.order_value_egp, t.sent_at;
end $$;

-- For the relay-transfer Edge Function: where the photo is.
create function public.relay_transfer_file(p_key text, p_id uuid) returns text
language sql stable security definer set search_path = '' as $$
  select t.order_id::text || '/transfer' from public.order_transfers t join public.orders o on o.id = t.order_id
   where t.order_id = p_id and o.shop_id = public.relay_shop(p_key)
$$;

-- What Relay found, and the state after it. An answer about an older photo, or after the money was
-- confirmed or refused, changes nothing. The amount must be the order's, or the order's with the
-- delivery fee, which customers often send together.
create function public.relay_transfer_result(p_key text, p_id uuid, p_sent_at timestamptz, p_state text, p_amount numeric default null) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_shop uuid := public.relay_shop(p_key);
  v_order public.orders; v_transfer public.order_transfers; v_state text := p_state; v_courier uuid;
begin
  if p_state is null or p_state not in ('checking', 'confirmed', 'no_sms', 'mismatch', 'duplicate') then
    raise exception 'invalid_transfer_state' using errcode = 'P0001';
  end if;
  -- The order first, as everywhere: its delivery may be written at the same moment.
  select * into v_order from public.orders where id = p_id and shop_id = v_shop for update;
  select * into v_transfer from public.order_transfers where order_id = v_order.id for update;
  if not found then raise exception 'order_not_found' using errcode = 'P0002'; end if;
  if v_transfer.sent_at <> p_sent_at or v_transfer.state in ('confirmed', 'refused') then return v_transfer.state; end if;
  if v_state = 'confirmed' and (p_amount in (v_order.order_value_egp, v_order.order_value_egp + v_order.delivery_fee_egp)) is not true then
    v_state := 'mismatch';
  end if;
  update public.order_transfers set state = v_state, amount_found = p_amount, taken_at = coalesce(taken_at, now()) where order_id = p_id;
  if v_state = 'confirmed' then
    update public.order_cash set received_at = now(), received_via = 'relay' where order_id = p_id and received_at is null
    returning courier_id into v_courier;
    if found then
      perform public.send_push(public.user_push_tokens(v_courier), 'التحويل اتأكد',
        'فلوس الأوردر وصلت المحل، ومش مطلوب منك حاجة.', jsonb_build_object('cash', true));
    end if;
  end if;
  return v_state;
end $$;

-- As before, plus: a transfer confirmed on the way is received the moment the order is delivered.
create or replace function public.add_order_cash() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_sure boolean := exists (select 1 from public.order_transfers where order_id = new.id and state = 'confirmed');
begin
  insert into public.order_cash (order_id, shop_id, courier_id, amount_egp, delivered_at, received_at, received_via)
  values (new.id, new.shop_id, new.courier_id, new.order_value_egp, coalesce(new.delivered_at, now()),
          case when v_sure then now() end, case when v_sure then 'relay' end)
  on conflict (order_id) do nothing;
  return null;
end $$;

-- ------------------------------------------------------ the lists
-- As before, plus: the transfer of the order, and who confirmed the money.
drop function public.shop_cash();
create function public.shop_cash()
returns table (
  order_id uuid, courier_id uuid, courier_name text, courier_phone text, dropoff_address text,
  amount_egp numeric, delivered_at timestamptz, received_at timestamptz, received_by_name text, received_by_me boolean,
  received_via text, transfer_state text
)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare v_shop uuid := public.my_shop_id();
begin
  if v_shop is null then raise exception 'not_a_shop_account' using errcode = '42501'; end if;
  return query
    select m.order_id, m.courier_id, nullif(trim(cp.full_name), ''), cp.phone, o.dropoff_address,
           m.amount_egp, m.delivered_at, m.received_at, nullif(trim(rp.full_name), ''),
           m.received_by is not distinct from auth.uid(), m.received_via, t.state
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
  delivered_at timestamptz, transfer_state text
)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if not exists (select 1 from public.couriers where id = auth.uid()) then
    raise exception 'not_a_courier_account' using errcode = '42501';
  end if;
  return query
    select m.order_id, m.shop_id, s.name, coalesce(s.phone, sp.phone), o.dropoff_address, m.amount_egp, m.delivered_at, t.state
      from public.order_cash m
      join public.orders o on o.id = m.order_id
      join public.shops s on s.id = m.shop_id
      join public.profiles sp on sp.id = s.owner_id
      left join public.order_transfers t on t.order_id = m.order_id
     where m.courier_id = auth.uid() and m.received_at is null and coalesce(s.phone, sp.phone) is not null
     order by m.delivered_at;
end $$;

-- ------------------------------------------------------ erasing a shop
-- The dashboard deletes the photos first.
do $$
declare v_old text; v_new text;
begin
  select pg_get_functiondef('public.admin_erase_user(uuid)'::regprocedure) into v_old;
  v_new := replace(v_old, '  delete from public.shop_customers where shop_id = v_shop;',
    '  delete from public.shop_customers where shop_id = v_shop;
  delete from public.shop_relays where shop_id = v_shop;
  delete from public.order_transfers t using public.orders o where o.id = t.order_id and o.shop_id = v_shop;');
  if v_new = v_old then raise exception 'nothing to change in admin_erase_user'; end if;
  execute v_new;
end $$;

-- ------------------------------------------------------ privileges
revoke execute on function
  public.my_owned_shop(), public.make_relay_key(), public.remove_relay_key(), public.relay_link(), public.awaits_transfer(uuid),
  public.transfer_order(text), public.attach_order_transfer(uuid), public.shop_refuse_transfer(uuid), public.relay_shop(text),
  public.relay_transfers(text), public.relay_transfer_file(text, uuid),
  public.relay_transfer_result(text, uuid, timestamptz, text, numeric), public.shop_cash(), public.courier_cash()
from anon, authenticated, public;
grant execute on function
  public.make_relay_key(), public.remove_relay_key(), public.relay_link(), public.awaits_transfer(uuid), public.transfer_order(text),
  public.attach_order_transfer(uuid), public.shop_refuse_transfer(uuid), public.shop_cash(), public.courier_cash()
to authenticated;
-- Relay has no account: the shop's key is what lets it in.
grant execute on function public.relay_transfers(text), public.relay_transfer_result(text, uuid, timestamptz, text, numeric) to anon;
grant execute on function public.relay_transfer_file(text, uuid) to service_role;
