-- What is owed to Mashaweer is paid by transfer, from the apps: a courier pays the day's fee, a shop pays
-- its month. They send a screenshot of the transfer, the admin's Relay looks for the bank's message, and
-- the fee is recorded and the shift starts, or the subscription is renewed, by itself. What Relay can't
-- confirm, an admin accepts or refuses with the screenshot in front of them. A screenshot alone confirms
-- nothing.

-- ------------------------------------------------------ the settings
-- The fee and where to send it. A fee of 0 or no number: paying from the app is off, as before this.
insert into public.app_settings (key, value) values
  ('day_pass_fee_egp', '50'), ('transfer_number', '""'), ('transfer_link', '""'),
  ('shop_transfer_number', '""'), ('shop_transfer_link', '""')
on conflict (key) do nothing;

-- Where the money goes is the owner's to say, so only the super admin changes it.
create function public.check_pay_to(p_number text, p_link text) returns void
language plpgsql immutable set search_path = '' as $$
begin
  if (p_number <> '' and p_number !~ '^[0-9A-Za-z@._+ -]{5,60}$')
     or (p_link <> '' and (length(p_link) > 300 or p_link !~ '^https://[^[:space:]<>"]+$')) then
    raise exception 'invalid_transfer_setting' using errcode = 'P0001';
  end if;
end $$;

create function public.admin_save_transfer_settings(p_fee numeric, p_number text, p_link text default '')
returns void
language plpgsql security definer set search_path = '' as $$
declare v_number text := trim(coalesce(p_number, '')); v_link text := trim(coalesce(p_link, ''));
begin
  if not public.is_super_admin() then raise exception 'super_admin_only' using errcode = '42501'; end if;
  if (p_fee between 0 and 100000 and p_fee = round(p_fee, 2)) is not true then
    raise exception 'invalid_transfer_setting' using errcode = 'P0001';
  end if;
  perform public.check_pay_to(v_number, v_link);
  update public.app_settings a set value = v.value, updated_at = now()
    from (values ('day_pass_fee_egp', to_jsonb(p_fee)), ('transfer_number', to_jsonb(v_number)),
                 ('transfer_link', to_jsonb(v_link))) v (key, value)
   where a.key = v.key and a.value is distinct from v.value;
end $$;

create function public.admin_save_shop_transfer_settings(p_number text, p_link text default '')
returns void
language plpgsql security definer set search_path = '' as $$
declare v_number text := trim(coalesce(p_number, '')); v_link text := trim(coalesce(p_link, ''));
begin
  if not public.is_super_admin() then raise exception 'super_admin_only' using errcode = '42501'; end if;
  perform public.check_pay_to(v_number, v_link);
  update public.app_settings a set value = v.value, updated_at = now()
    from (values ('shop_transfer_number', to_jsonb(v_number)), ('shop_transfer_link', to_jsonb(v_link))) v (key, value)
   where a.key = v.key and a.value is distinct from v.value;
end $$;

-- ------------------------------------------------------ what each shop pays
-- Every shop has its own monthly amount and plan, set by an admin. A shop without one can't pay from the app.
create table public.shop_fees (
  shop_id uuid primary key references public.shops (id) on delete cascade,
  -- The same, under the name that the admin log reads.
  id uuid generated always as (shop_id) stored,
  amount_egp numeric(10,2) not null check (amount_egp > 0),
  with_relay boolean not null default false,
  updated_at timestamptz not null default now()
);
revoke all on public.shop_fees from anon, authenticated;
grant select on public.shop_fees to authenticated;
alter table public.shop_fees enable row level security;
create policy shop_fees_of_the_shop on public.shop_fees for select to authenticated
  using (shop_id = public.my_shop_id() or (select public.is_admin()));
create trigger shop_fees_admin_log after insert or update or delete on public.shop_fees
  for each row execute function public.log_admin_action('shop_id', 'amount_egp', 'with_relay');

-- No amount: the shop's is removed. The new amount counts from the next screenshot.
create function public.admin_set_shop_fee(p_shop uuid, p_amount numeric, p_with_relay boolean default false)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admin_only' using errcode = '42501'; end if;
  if p_amount is null then
    delete from public.shop_fees where shop_id = p_shop;
    return;
  end if;
  if (p_amount > 0 and p_amount <= 1000000 and p_amount = round(p_amount, 2)) is not true or p_with_relay is null then
    raise exception 'invalid_transfer_setting' using errcode = 'P0001';
  end if;
  insert into public.shop_fees (shop_id, amount_egp, with_relay) values (p_shop, p_amount, p_with_relay)
  on conflict (shop_id) do update set amount_egp = excluded.amount_egp, with_relay = excluded.with_relay, updated_at = now();
end $$;

-- ------------------------------------------------------ the admin's Relay
-- One link for the whole of Mashaweer, beside the shops' own. Only the key's SHA-256 is kept.
create table public.admin_relay (
  only_row boolean primary key default true check (only_row),
  key_hash text not null unique check (key_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  seen_at timestamptz
);
revoke all on public.admin_relay from anon, authenticated;
alter table public.admin_relay enable row level security;

-- Shown once. A new key ends the one before.
create function public.make_admin_relay_key() returns text
language plpgsql security definer set search_path = '' as $$
declare v_key text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if not public.is_super_admin() then raise exception 'super_admin_only' using errcode = '42501'; end if;
  insert into public.admin_relay (key_hash) values (encode(sha256(convert_to(v_key, 'UTF8')), 'hex'))
  on conflict (only_row) do update set key_hash = excluded.key_hash, created_at = now(), seen_at = null;
  return v_key;
end $$;

create function public.remove_admin_relay_key() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_super_admin() then raise exception 'super_admin_only' using errcode = '42501'; end if;
  delete from public.admin_relay where only_row;
end $$;

-- No row: not linked. seen_at is empty until Relay first calls.
create function public.admin_relay_link() returns table (created_at timestamptz, seen_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admin_only' using errcode = '42501'; end if;
  return query select r.created_at, r.seen_at from public.admin_relay r;
end $$;

create function public.is_admin_relay(p_key text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admin_relay where key_hash = encode(sha256(convert_to(p_key, 'UTF8')), 'hex'))
$$;

-- ------------------------------------------------------ the payments
create table public.fee_transfers (
  id uuid primary key,
  -- One of the two: a courier's day, or a shop's month.
  courier_id uuid references public.couriers (id) on delete cascade,
  shop_id uuid references public.shops (id) on delete cascade,
  -- Whose sign-in sent it. The screenshot is order-receipts/fee/<sent_by>/<id>.
  sent_by uuid not null references public.profiles (id) on delete cascade,
  -- The day it was sent; for a courier, the day whose fee this pays.
  day date not null,
  -- As it was owed when the screenshot was sent.
  amount_egp numeric(10,2) not null check (amount_egp > 0),
  with_relay boolean not null default false,
  sent_at timestamptz not null default now(),
  -- As order_transfers: waiting, checking, no_sms, mismatch, duplicate, confirmed, refused.
  state text not null default 'waiting'
    check (state in ('waiting', 'checking', 'confirmed', 'no_sms', 'mismatch', 'duplicate', 'refused')),
  amount_found numeric(10,2),
  taken_at timestamptz,
  confirmed_via text check (confirmed_via in ('relay', 'admin')),
  decided_by uuid references public.profiles (id) on delete set null,
  decided_at timestamptz,
  check (num_nonnulls(courier_id, shop_id) = 1)
);
create index fee_transfers_recent on public.fee_transfers (sent_at desc);
create index fee_transfers_of_courier on public.fee_transfers (courier_id, day);
create index fee_transfers_of_shop on public.fee_transfers (shop_id, sent_at desc);
revoke all on public.fee_transfers from anon, authenticated;
grant select on public.fee_transfers to authenticated;
alter table public.fee_transfers enable row level security;
create policy fee_transfers_own_or_admin on public.fee_transfers for select to authenticated
  using (courier_id = auth.uid() or shop_id = public.my_shop_id() or (select public.is_admin()));

-- A courier or a shop's owner adds their screenshot once; it is never replaced.
create function public.own_fee_file(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_name ~ '^fee/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
     and split_part(p_name, '/', 2) = auth.uid()::text
     and (exists (select 1 from public.couriers where id = auth.uid() and status = 'approved')
          or public.i_own_shop(public.my_shop_id()))
$$;
create policy fee_files_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'order-receipts' and public.own_fee_file(name));
create policy fee_files_select on storage.objects for select to authenticated
  using (bucket_id = 'order-receipts' and public.own_fee_file(name));

create function public.has_fee_file(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from storage.objects
                  where bucket_id = 'order-receipts' and name = 'fee/' || auth.uid() || '/' || p_id)
$$;

-- Called after the upload.
create function public.courier_send_fee(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_courier public.couriers;
  v_fee numeric := public.setting_text('day_pass_fee_egp')::numeric;
begin
  -- Locked: two presses don't make two payments.
  select * into v_courier from public.couriers where id = auth.uid() for no key update;
  if not found then raise exception 'not_a_courier_account' using errcode = '42501'; end if;
  if v_courier.status <> 'approved' then raise exception 'courier_not_approved' using errcode = 'P0001'; end if;
  if (v_fee > 0 and public.setting_text('transfer_number') <> '') is not true then
    raise exception 'fee_transfer_off' using errcode = 'P0001';
  end if;
  if public.courier_has_day_pass(v_courier.id) then raise exception 'fee_already_paid' using errcode = 'P0001'; end if;
  if exists (select 1 from public.fee_transfers
              where courier_id = v_courier.id and day = public.cairo_today() and state in ('waiting', 'checking')) then
    raise exception 'fee_transfer_pending' using errcode = 'P0001';
  end if;
  if (select count(*) from public.fee_transfers where courier_id = v_courier.id and day = public.cairo_today()) >= 5 then
    raise exception 'too_many_fee_transfers' using errcode = 'P0001';
  end if;
  if not public.has_fee_file(p_id) then raise exception 'invalid_document' using errcode = 'P0001'; end if;
  insert into public.fee_transfers (id, courier_id, sent_by, day, amount_egp)
  values (p_id, v_courier.id, v_courier.id, public.cairo_today(), v_fee);
end $$;

create function public.shop_send_fee(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_shop uuid := public.my_owned_shop(); v_fee public.shop_fees;
begin
  -- Locked: two presses don't make two payments.
  perform 1 from public.shops where id = v_shop for no key update;
  select * into v_fee from public.shop_fees where shop_id = v_shop;
  if not found or public.setting_text('shop_transfer_number') = '' then
    raise exception 'fee_transfer_off' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.fee_transfers where shop_id = v_shop and state in ('waiting', 'checking')) then
    raise exception 'fee_transfer_pending' using errcode = 'P0001';
  end if;
  if (select count(*) from public.fee_transfers where shop_id = v_shop and day = public.cairo_today()) >= 5 then
    raise exception 'too_many_fee_transfers' using errcode = 'P0001';
  end if;
  if not public.has_fee_file(p_id) then raise exception 'invalid_document' using errcode = 'P0001'; end if;
  insert into public.fee_transfers (id, shop_id, sent_by, day, amount_egp, with_relay)
  values (p_id, v_shop, auth.uid(), public.cairo_today(), v_fee.amount_egp, v_fee.with_relay);
end $$;

-- What the courier's app shows: the fee, where to send it, and today's last screenshot.
create function public.courier_fee()
returns table (
  fee_egp numeric, pay_number text, pay_link text, paid boolean,
  transfer_id uuid, state text, sent_at timestamptz, amount_egp numeric, amount_found numeric
)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if not exists (select 1 from public.couriers where id = auth.uid()) then
    raise exception 'not_a_courier_account' using errcode = '42501';
  end if;
  return query
    select public.setting_text('day_pass_fee_egp')::numeric, public.setting_text('transfer_number'),
           public.setting_text('transfer_link'), public.courier_has_day_pass(auth.uid()),
           t.id, t.state, t.sent_at, t.amount_egp, t.amount_found
      from (select 1) one
      left join lateral (
        select * from public.fee_transfers
         where courier_id = auth.uid() and day = public.cairo_today()
         order by sent_at desc limit 1) t on true;
end $$;

-- What the shop's owner sees: their month's amount and the last screenshot of the past week.
-- fee_egp is null until an admin sets it.
create function public.shop_fee()
returns table (
  fee_egp numeric, with_relay boolean, pay_number text, pay_link text, ends_on date,
  transfer_id uuid, state text, sent_at timestamptz, amount_egp numeric, amount_found numeric
)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare v_shop uuid := public.my_owned_shop();
begin
  return query
    select f.amount_egp, f.with_relay, public.setting_text('shop_transfer_number'),
           public.setting_text('shop_transfer_link'),
           (select max(s.ends_on) from public.subscriptions s where s.shop_id = v_shop),
           t.id, t.state, t.sent_at, t.amount_egp, t.amount_found
      from (select 1) one
      left join public.shop_fees f on f.shop_id = v_shop
      left join lateral (
        select * from public.fee_transfers
         where shop_id = v_shop and sent_at > now() - interval '7 days'
         order by sent_at desc limit 1) t on true;
end $$;

-- The money arrived. A courier's fee is recorded and, if it is today's, the shift starts. A shop gets a
-- month, after the one it already has.
create function public.confirm_fee_transfer(p_id uuid, p_via text, p_by uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.fee_transfers; v_started boolean := false; v_from date; v_to date;
begin
  update public.fee_transfers
     set state = 'confirmed', confirmed_via = p_via, decided_by = p_by, decided_at = now()
   where id = p_id and state <> 'confirmed'
  returning * into v;
  if not found then return; end if;

  if v.shop_id is not null then
    perform 1 from public.shops where id = v.shop_id for no key update;
    select greatest(public.cairo_today(), coalesce(max(ends_on) + 1, public.cairo_today())) into v_from
      from public.subscriptions where shop_id = v.shop_id;
    v_to := (v_from + interval '1 month')::date - 1;
    insert into public.subscriptions (shop_id, amount_egp, starts_on, ends_on, method, recorded_by, with_relay)
    values (v.shop_id, v.amount_egp, v_from, v_to, 'instapay', p_by, v.with_relay);
    perform public.send_push(public.shop_push_tokens(v.shop_id), 'التحويل اتأكد، واشتراكك اتجدد',
      'ساري لحد ' || to_char(v_to, 'DD/MM') || '.', '{}'::jsonb);
    return;
  end if;

  -- On shift before the fee is written, so that an order waiting nearby is told to them.
  if v.day = public.cairo_today() then
    update public.couriers set is_available = true where id = v.courier_id and status = 'approved' and not is_available;
    v_started := found;
  end if;
  insert into public.courier_day_passes (courier_id, pass_date, amount_egp, method, recorded_by)
  values (v.courier_id, v.day, v.amount_egp, 'instapay', p_by)
  on conflict (courier_id, pass_date) do nothing;
  perform public.send_push(public.user_push_tokens(v.courier_id),
    case when v_started then 'التحويل اتأكد، ورديتك بدأت' else 'التحويل اتأكد' end,
    case when v_started then 'افتح التطبيق عشان مكانك يوصل للمحلات.'
         else 'رسوم ' || trim_scale(v.amount_egp)::text || ' جنيه اتسجّلت.' end,
    '{}'::jsonb);
end $$;

create function public.admin_confirm_fee_transfer(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admin_only' using errcode = '42501'; end if;
  perform 1 from public.fee_transfers where id = p_id for update;
  if not found then raise exception 'transfer_not_found' using errcode = 'P0002'; end if;
  perform public.confirm_fee_transfer(p_id, 'admin', auth.uid());
end $$;

create function public.admin_refuse_fee_transfer(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.fee_transfers;
begin
  if not public.is_admin() then raise exception 'admin_only' using errcode = '42501'; end if;
  update public.fee_transfers set state = 'refused', decided_by = auth.uid(), decided_at = now()
   where id = p_id and state not in ('confirmed', 'refused')
  returning * into v;
  if not found then raise exception 'transfer_not_found' using errcode = 'P0002'; end if;
  perform public.send_push(
    case when v.shop_id is null then public.user_push_tokens(v.courier_id) else public.shop_push_tokens(v.shop_id) end,
    'التحويل ما وصلش', 'الإدارة ما لقتش الفلوس. ابعت صورة التحويل الصح أو كلّم الإدارة.', '{}'::jsonb);
end $$;

-- ------------------------------------------------------ the lists
-- The payments of the last 7 days, those that wait for someone first.
create function public.admin_fee_transfers()
returns table (
  id uuid, courier_id uuid, shop_id uuid, sent_by uuid, name text, phone text, day date, amount_egp numeric,
  sent_at timestamptz, state text, amount_found numeric, confirmed_via text
)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if not public.is_admin() then raise exception 'admin_only' using errcode = '42501'; end if;
  return query
    select t.id, t.courier_id, t.shop_id, t.sent_by, coalesce(s.name, nullif(trim(p.full_name), '')), p.phone,
           t.day, t.amount_egp, t.sent_at, t.state, t.amount_found, t.confirmed_via
      from public.fee_transfers t
      join public.profiles p on p.id = t.sent_by
      left join public.shops s on s.id = t.shop_id
     where t.sent_at > now() - interval '7 days'
     order by (t.state in ('waiting', 'checking', 'no_sms', 'mismatch')) desc, t.sent_at desc
     limit 500;
end $$;

-- Customers' transfers to all shops, to follow. The shop is the one that accepts or refuses.
create function public.admin_shop_transfers()
returns table (
  order_id uuid, shop_id uuid, shop_name text, courier_name text, dropoff_address text, amount_egp numeric,
  sent_at timestamptz, state text, amount_found numeric, received_at timestamptz, received_via text
)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if not public.is_admin() then raise exception 'admin_only' using errcode = '42501'; end if;
  return query
    select t.order_id, o.shop_id, s.name, nullif(trim(p.full_name), ''), o.dropoff_address, o.order_value_egp,
           t.sent_at, t.state, t.amount_found, m.received_at, m.received_via
      from public.order_transfers t
      join public.orders o on o.id = t.order_id and o.status <> 'cancelled'
      join public.shops s on s.id = o.shop_id
      left join public.profiles p on p.id = o.courier_id
      left join public.order_cash m on m.order_id = t.order_id
     where t.sent_at > now() - interval '7 days'
     order by t.sent_at desc
     limit 500;
end $$;

-- Whether the signed-in shop, or employee, has the transfers page: it comes with the plan with Relay.
create function public.shop_transfers_on() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.shop_has_relay_plan(public.my_shop_id()), false)
$$;

create function public.shop_transfers()
returns table (
  order_id uuid, courier_name text, dropoff_address text, amount_egp numeric, sent_at timestamptz,
  state text, amount_found numeric, delivered boolean, received_at timestamptz, received_via text
)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare v_shop uuid := public.my_shop_id();
begin
  if v_shop is null then raise exception 'not_a_shop_account' using errcode = '42501'; end if;
  if not public.shop_has_relay_plan(v_shop) then raise exception 'relay_not_in_plan' using errcode = 'P0001'; end if;
  return query
    select t.order_id, nullif(trim(p.full_name), ''), o.dropoff_address, o.order_value_egp, t.sent_at,
           t.state, t.amount_found, m.order_id is not null, m.received_at, m.received_via
      from public.order_transfers t
      join public.orders o on o.id = t.order_id and o.shop_id = v_shop and o.status <> 'cancelled'
      left join public.profiles p on p.id = o.courier_id
      left join public.order_cash m on m.order_id = t.order_id
     where t.sent_at > now() - interval '7 days'
     order by t.sent_at desc
     limit 500;
end $$;

-- ------------------------------------------------------ Relay
-- The same three calls as for a shop. With the admin's key they are about the couriers' fees, and the id
-- is the payment's.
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
      select t.order_id, o.order_value_egp from public.order_transfers t join public.orders o on o.id = t.order_id
       where o.shop_id = v_shop and o.status <> 'cancelled' and t.state = 'waiting'
         and (t.taken_at is null or t.taken_at < now() - interval '10 minutes')
         and not exists (select 1 from public.order_cash m where m.order_id = t.order_id and m.received_at is not null)
       order by t.sent_at limit 10 for update of t skip locked)
    update public.order_transfers t set taken_at = now() from next where t.order_id = next.order_id
    returning t.order_id, next.order_value_egp, t.sent_at;
end $$;

create or replace function public.relay_transfer_file(p_key text, p_id uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
begin
  if public.is_admin_relay(p_key) then
    return (select 'fee/' || sent_by || '/' || id from public.fee_transfers where id = p_id);
  end if;
  return (select t.order_id::text || '/transfer' from public.order_transfers t join public.orders o on o.id = t.order_id
           where t.order_id = p_id and o.shop_id = public.relay_shop(p_key));
end $$;

-- The admin's side of relay_transfer_result. A confirmation must be of the fee's amount.
create function public.relay_fee_result(p_id uuid, p_sent_at timestamptz, p_state text, p_amount numeric) returns text
language plpgsql security definer set search_path = '' as $$
declare v public.fee_transfers; v_state text := p_state;
begin
  select * into v from public.fee_transfers where id = p_id for update;
  if not found then raise exception 'order_not_found' using errcode = 'P0002'; end if;
  if v.sent_at <> p_sent_at or v.state in ('confirmed', 'refused') then return v.state; end if;
  if v_state = 'confirmed' and (p_amount = v.amount_egp) is not true then v_state := 'mismatch'; end if;
  -- A confirmation is written by confirm_courier_transfer, once, together with what follows from it.
  update public.fee_transfers
     set state = case when v_state = 'confirmed' then state else v_state end,
         amount_found = p_amount, taken_at = coalesce(taken_at, now())
   where id = p_id;
  if v_state = 'confirmed' then
    perform public.confirm_fee_transfer(p_id, 'relay', null);
  elsif v_state in ('no_sms', 'mismatch') and v.state <> v_state then
    perform public.send_push(public.admin_push_tokens(), 'تحويل رسوم محتاج مراجعتك',
      coalesce((select name from public.shops where id = v.shop_id),
               (select nullif(trim(full_name), '') from public.profiles where id = v.courier_id), 'طيار') || ' · '
        || trim_scale(v.amount_egp)::text || ' جنيه', '{}'::jsonb);
  end if;
  return v_state;
end $$;

-- As before (20261227003000_transfers.sql), plus the admin's key.
do $$
declare v_old text; v_new text;
begin
  select pg_get_functiondef('public.relay_transfer_result(text, uuid, timestamptz, text, numeric)'::regprocedure) into v_old;
  v_new := replace(v_old, '  -- The order first, as everywhere: its delivery may be written at the same moment.',
    '  if public.is_admin_relay(p_key) then return public.relay_fee_result(p_id, p_sent_at, p_state, p_amount); end if;
  v_shop := public.relay_shop(p_key);
  -- The order first, as everywhere: its delivery may be written at the same moment.');
  v_new := replace(v_new, 'v_shop uuid := public.relay_shop(p_key);', 'v_shop uuid;');
  if v_new = v_old or position('v_shop uuid;' in v_new) = 0 then raise exception 'nothing to change in relay_transfer_result'; end if;
  execute v_new;
end $$;

-- ------------------------------------------------------ the admin log
do $$
declare v_old text; v_new text;
begin
  select pg_get_functiondef('public.admin_action_log(integer)'::regprocedure) into v_old;
  v_new := replace(v_old, 'when ''courier_day_passes'' then',
    'when ''shop_fees'' then (select s.name from public.shops s where s.id::text = a.target_id)
               when ''courier_day_passes'' then');
  if v_new = v_old then raise exception 'nothing to change in admin_action_log'; end if;
  execute v_new;
end $$;

-- ------------------------------------------------------ erasing an account
-- The dashboard deletes the screenshots first.
do $$
declare v_old text; v_new text;
begin
  select pg_get_functiondef('public.admin_erase_user(uuid)'::regprocedure) into v_old;
  v_new := replace(v_old, '  delete from public.location_pings where courier_id = p_user;',
    '  delete from public.location_pings where courier_id = p_user;
  delete from public.fee_transfers where courier_id = p_user or shop_id = v_shop or sent_by = p_user;
  delete from public.shop_fees where shop_id = v_shop;');
  if v_new = v_old then raise exception 'nothing to change in admin_erase_user'; end if;
  execute v_new;
end $$;

-- ------------------------------------------------------ privileges
revoke execute on function
  public.check_pay_to(text, text), public.admin_save_transfer_settings(numeric, text, text),
  public.admin_save_shop_transfer_settings(text, text), public.admin_set_shop_fee(uuid, numeric, boolean),
  public.make_admin_relay_key(), public.remove_admin_relay_key(), public.admin_relay_link(), public.is_admin_relay(text),
  public.own_fee_file(text), public.has_fee_file(uuid), public.courier_send_fee(uuid), public.shop_send_fee(uuid),
  public.courier_fee(), public.shop_fee(), public.confirm_fee_transfer(uuid, text, uuid),
  public.admin_confirm_fee_transfer(uuid), public.admin_refuse_fee_transfer(uuid), public.admin_fee_transfers(),
  public.admin_shop_transfers(), public.shop_transfers_on(), public.shop_transfers(),
  public.relay_fee_result(uuid, timestamptz, text, numeric)
from anon, authenticated, public;
grant execute on function
  public.admin_save_transfer_settings(numeric, text, text), public.admin_save_shop_transfer_settings(text, text),
  public.admin_set_shop_fee(uuid, numeric, boolean), public.make_admin_relay_key(), public.remove_admin_relay_key(),
  public.admin_relay_link(), public.own_fee_file(text), public.courier_send_fee(uuid), public.shop_send_fee(uuid),
  public.courier_fee(), public.shop_fee(), public.admin_confirm_fee_transfer(uuid), public.admin_refuse_fee_transfer(uuid),
  public.admin_fee_transfers(), public.admin_shop_transfers(), public.shop_transfers_on(), public.shop_transfers()
to authenticated;

-- The apps follow their payments live.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.fee_transfers;
  end if;
end $$;
