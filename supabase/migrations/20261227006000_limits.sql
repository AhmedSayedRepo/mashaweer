-- How much one account or one visitor may add, numbers that have to be numbers, and who reads the shop's fees.

create or replace function pg_temp.patch(p_function regprocedure, p_from text, p_to text) returns void
language plpgsql as $$
declare v_old text := pg_get_functiondef(p_function); v_new text := replace(v_old, p_from, p_to);
begin
  if v_new = v_old then raise exception 'nothing to change in %', p_function; end if;
  execute v_new;
end $$;

-- ------------------------------------------------------ photos
-- A courier adds their papers while they wait for approval, or later one that is still missing. What the admin
-- approved stays as it was. Twenty files in all, straight in the courier's own folder, never replaced.
create function public.may_add_courier_doc(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_name ~ ('^' || auth.uid()::text || '/[^/]{1,100}$')
     and exists (select 1 from public.couriers c
                  where c.id = auth.uid()
                    and (c.status = 'pending' or (c.status = 'approved' and (c.national_id_path is null or c.license_path is null))))
     and (select count(*) from storage.objects o
           where o.bucket_id = 'courier-docs' and o.name like auth.uid()::text || '/%') < 20
$$;
alter policy courier_docs_insert on storage.objects
  with check (bucket_id = 'courier-docs' and public.may_add_courier_doc(name));
-- The app gives every photo its own name.
alter policy courier_docs_update on storage.objects using (false) with check (false);

create or replace function public.set_my_courier_doc(p_kind text, p_path text) returns public.couriers
language plpgsql security definer set search_path = '' as $$
declare v public.couriers;
begin
  if p_kind not in ('national_id', 'license')
     or p_path is null or p_path not like auth.uid()::text || '/%' or p_path like '%..%' or length(p_path) > 150 then
    raise exception 'invalid_document' using errcode = 'P0001';
  end if;
  update public.couriers
     set national_id_path = case when p_kind = 'national_id' then p_path else national_id_path end,
         license_path = case when p_kind = 'license' then p_path else license_path end
   where id = auth.uid()
     and (status = 'pending'
          or (status = 'approved' and case p_kind when 'national_id' then national_id_path else license_path end is null))
  returning * into v;
  if not found then
    if exists (select 1 from public.couriers where id = auth.uid()) then
      raise exception 'papers_approved' using errcode = 'P0001';
    end if;
    raise exception 'not_a_courier_account' using errcode = '42501';
  end if;
  return v;
end $$;

-- Ten screenshots of fees a day, from an approved courier or the owner of an active shop. Reading one's own
-- (own_fee_file) asks for neither.
create function public.may_add_fee_file() returns boolean
language sql stable security definer set search_path = '' as $$
  select (exists (select 1 from public.couriers where id = auth.uid() and status = 'approved')
          or exists (select 1 from public.shops where owner_id = auth.uid() and status = 'active'))
     and (select count(*) from storage.objects o
           where o.bucket_id = 'order-receipts' and o.name like 'fee/' || auth.uid()::text || '/%'
             and o.created_at > now() - interval '1 day') < 10
$$;
alter policy fee_files_insert on storage.objects
  with check (bucket_id = 'order-receipts' and public.own_fee_file(name) and public.may_add_fee_file());

-- What Relay can read: a larger photo of a transfer could never be checked.
update storage.buckets set file_size_limit = 8388608 where id = 'order-receipts';

-- ------------------------------------------------------ the customer book
-- As before, plus: only an active shop imports, and a book holds 20,000 customers.
create or replace function public.import_shop_customers(p_rows jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_shop public.shops;
  v_row jsonb;
  v_count integer := 0;
begin
  -- Locked so that the count at the end holds.
  select * into v_shop from public.shops where id = public.my_shop_id() for no key update;
  if not found then
    raise exception 'not_a_shop_account' using errcode = '42501';
  end if;
  if v_shop.status <> 'active' then raise exception 'shop_not_active' using errcode = 'P0001'; end if;
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) > 5000 then
    raise exception 'too_many_rows' using errcode = '22023';
  end if;
  for v_row in select * from jsonb_array_elements(p_rows) loop
    if (v_row ->> 'phone') ~ '^\+[0-9]{10,15}$' then
      perform public.remember_customer(v_shop.id, v_row ->> 'phone', left(coalesce(v_row ->> 'name', ''), 200),
        left(coalesce(v_row ->> 'address', ''), 500), null, null, false);
      v_count := v_count + 1;
    end if;
  end loop;
  if (select count(*) from public.shop_customers where shop_id = v_shop.id) > 20000 then
    raise exception 'too_many_customers' using errcode = 'P0001';
  end if;
  return v_count;
end $$;

select pg_temp.patch('public.save_shop_customer(uuid, text, text, text, text)',
  '    if p_customer is null then',
  '    if p_customer is null then
      if (select count(*) from public.shop_customers where shop_id = v_shop) >= 20000 then
        raise exception ''too_many_customers'' using errcode = ''P0001'';
      end if;');

-- ------------------------------------------------------ names and numbers
-- The same lengths that the admin's forms have.
update public.profiles set full_name = left(full_name, 80) where length(full_name) > 80;
update public.shops
   set name = left(trim(name), 80), category = left(category, 40), address_text = left(address_text, 300), phone = left(phone, 20)
 where length(name) > 80 or length(category) > 40 or length(address_text) > 300 or length(phone) > 20;
alter table public.profiles add constraint profiles_name_length check (length(full_name) <= 80);
alter table public.shops add constraint shops_text_lengths
  check (length(name) <= 80 and length(category) <= 40 and length(address_text) <= 300 and length(phone) <= 20);

-- NaN passes >= 0, and turns every total it is added to into NaN. One already written counts as nothing.
update public.orders set order_value_egp = 0 where order_value_egp = 'NaN'::numeric;
update public.orders set delivery_fee_egp = 0 where delivery_fee_egp = 'NaN'::numeric;
delete from public.order_cash where amount_egp = 'NaN'::numeric;
alter table public.orders add constraint orders_real_amounts
  check (order_value_egp <> 'NaN'::numeric and delivery_fee_egp <> 'NaN'::numeric);
alter table public.order_cash add constraint order_cash_real_amount check (amount_egp <> 'NaN'::numeric);

-- As before, plus: real amounts, a real point, and text of a sensible length.
create or replace function public.create_order(
  p_dropoff_lng double precision, p_dropoff_lat double precision, p_dropoff_address text,
  p_customer_phone text, p_delivery_fee numeric,
  p_order_value numeric default 0, p_customer_name text default '', p_note text default ''
) returns public.orders
language plpgsql security definer set search_path = '' as $$
declare
  v_shop public.shops;
  v_order public.orders;
begin
  select * into v_shop from public.shops where id = public.my_shop_id();
  if not found then
    raise exception 'not_a_shop_account' using errcode = '42501';
  end if;
  if v_shop.status <> 'active' then
    raise exception 'shop_not_active' using errcode = 'P0001';
  end if;
  if not public.shop_has_active_subscription(v_shop.id) then
    raise exception 'subscription_inactive' using errcode = 'P0001';
  end if;
  if (p_delivery_fee between 0 and 10000 and coalesce(p_order_value, 0) between 0 and 1000000) is not true then
    raise exception 'invalid_amount' using errcode = 'P0001';
  end if;
  if not public.valid_point(p_dropoff_lat, p_dropoff_lng) then
    raise exception 'invalid_location' using errcode = 'P0001';
  end if;

  insert into public.orders (shop_id, zone_id, dropoff_location, dropoff_address,
                             order_value_egp, delivery_fee_egp, note)
  values (v_shop.id, v_shop.zone_id,
          extensions.st_setsrid(extensions.st_makepoint(p_dropoff_lng, p_dropoff_lat), 4326)::extensions.geography,
          left(p_dropoff_address, 500), coalesce(p_order_value, 0), p_delivery_fee, left(coalesce(p_note, ''), 1000))
  returning * into v_order;

  insert into public.order_contacts (order_id, customer_phone, customer_name)
  values (v_order.id, left(p_customer_phone, 30), left(coalesce(p_customer_name, ''), 200));

  return v_order;
end $$;

-- ------------------------------------------------------ visitors without an account
-- Where a request comes from, to count by. A home or a phone has a whole /64 of IPv6 addresses, so those are
-- one sender. Empty when nothing says (Cloudflare, in front of Supabase, does; a caller can't).
create function public.request_sender() returns text
language plpgsql stable set search_path = '' as $$
declare v_ip text := coalesce(nullif(current_setting('request.headers', true), '')::json ->> 'cf-connecting-ip', '');
begin
  if v_ip <> '' and family(v_ip::inet) = 6 then return network(set_masklen(v_ip::inet, 64))::text; end if;
  return v_ip;
exception when others then
  return left(v_ip, 60);
end $$;

-- As before, plus: a request that nobody answered goes after 30 days, and there is room for more of them.
create or replace function public.request_signup(p_role text, p_name text, p_phone text, p_area text default '', p_website text default '') returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_name text := regexp_replace(trim(coalesce(p_name, '')), '\s+', ' ', 'g');
  v_phone text := ltrim(trim(coalesce(p_phone, '')), '+');
  v_sender text := public.request_sender();
begin
  if coalesce(p_role, '') not in ('shop', 'courier') or length(v_name) not between 2 and 80 or v_phone !~ '^201[0125][0-9]{8}$' then
    raise exception 'invalid_signup' using errcode = 'P0001';
  end if;
  if coalesce(p_website, '') <> '' then return; end if;

  -- One at a time, so that the counts hold.
  perform pg_advisory_xact_lock(hashtext('request_signup'));
  delete from public.signup_attempts where at < now() - interval '1 day';
  delete from public.signup_requests where created_at < now() - interval '30 days';
  -- Many phones share one address on Egyptian mobile networks, so the limit for one is not tight.
  if (select count(*) from public.signup_attempts where ip = v_sender and v_sender <> '') >= 20
     or (select count(*) from public.signup_attempts where at > now() - interval '1 hour') >= 200
     or (select count(*) from public.signup_requests) >= 1000 then
    raise exception 'too_many_signups' using errcode = 'P0001';
  end if;
  insert into public.signup_attempts (ip) values (v_sender);

  -- Already a shop or a courier, or added and waiting. Someone who only asked for a code is neither.
  if exists (select 1 from public.shops s join public.profiles p on p.id = s.owner_id where ltrim(p.phone, '+') = v_phone)
     or exists (select 1 from public.couriers c join public.profiles p on p.id = c.id where ltrim(p.phone, '+') = v_phone)
     or exists (select 1 from public.account_invites where phone = v_phone) then
    return;
  end if;
  insert into public.signup_requests (role, name, phone, area)
  values (p_role::public.user_role, v_name, v_phone, left(trim(coalesce(p_area, '')), 80))
  on conflict (phone) do nothing;
end $$;

-- How many events each signed-out sender logged in an hour. Only a hash of where they are; gone the same day.
create table public.log_senders (
  sender text not null,
  hour timestamptz not null,
  events integer not null default 0,
  primary key (sender, hour)
);
create index log_senders_hour_idx on public.log_senders (hour);
revoke all on public.log_senders from anon, authenticated;
alter table public.log_senders enable row level security;

update public.app_settings set value = '3000', updated_at = now() where key = 'log_max_anon_hour' and value = '1000'::jsonb;
insert into public.app_settings (key, value) values ('log_max_anon_sender_hour', '200') on conflict (key) do nothing;

-- As before (20261222001500_admin_security.sql), plus: each signed-out sender has an hour's share of their own,
-- and at twice its size the table takes nothing from anyone.
create or replace function public.log_events(p_context jsonb, p_events jsonb) returns integer
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_user uuid := (select id from public.profiles where id = auth.uid());
  v_sender text;
  v_hour timestamptz := date_trunc('hour', now());
  v_recent integer;
  v_room integer;
  v_size bigint;
  v_limit bigint;
  v_full boolean;
  v_count integer;
begin
  if jsonb_typeof(p_events) is distinct from 'array' or jsonb_typeof(p_context) is distinct from 'object'
     or coalesce(p_context ->> 'app', '') not in ('shop', 'courier', 'admin_mobile', 'admin_web') then
    return 0;
  end if;

  if random() < 0.01 then
    perform public.purge_app_logs();
    delete from public.log_senders where hour < now() - interval '3 hours';
  end if;

  select count(*) into v_recent from public.app_logs
   where user_id is not distinct from v_user and app <> 'server' and created_at > now() - interval '1 hour';
  v_room := public.setting_int(case when v_user is null then 'log_max_anon_hour' else 'log_max_per_user_hour' end) - v_recent;
  if v_room <= 0 then return 0; end if;
  -- Signed-out senders stop at half the table, so they can't push out what users' apps report.
  v_size := pg_catalog.pg_total_relation_size('public.app_logs');
  v_limit := public.setting_int('log_max_table_mb') * 1048576::bigint;
  v_full := v_size > v_limit / case when v_user is null then 2 else 1 end;

  -- A full table still takes problems from signed-in users, up to twice its size, never anything else.
  if v_full and (v_user is null or v_size > v_limit * 2) then return 0; end if;

  if v_user is null then
    v_sender := encode(sha256(convert_to(public.request_sender(), 'UTF8')), 'hex');
    insert into public.log_senders (sender, hour) values (v_sender, v_hour) on conflict do nothing;
    -- Locked until the end, so that the count holds.
    select least(v_room, public.setting_int('log_max_anon_sender_hour') - s.events) into v_room
      from public.log_senders s where s.sender = v_sender and s.hour = v_hour for update;
    if v_room <= 0 then return 0; end if;
  end if;

  insert into public.app_logs (occurred_at, app, level, event, message, screen, data, user_id, session_id, install_id, app_version, device)
  select
    -- A phone with a wrong clock must not hide its events or keep them on top.
    case when t.at between now() - interval '7 days' and now() + interval '5 minutes' then t.at else now() end,
    p_context ->> 'app',
    e ->> 'level',
    left(e ->> 'event', 80),
    left(coalesce(e ->> 'message', ''), 1000),
    left(e ->> 'screen', 120),
    case when jsonb_typeof(e -> 'data') = 'object' and length((e -> 'data')::text) <= case when v_user is null then 2000 else 16000 end then e -> 'data'
         when e ? 'data' then '{"dropped": "too_big"}'::jsonb
         else '{}'::jsonb end,
    v_user,
    left(coalesce(e ->> 'session', p_context ->> 'session'), 40),
    left(p_context ->> 'install', 40),
    left(p_context ->> 'version', 80),
    left(p_context ->> 'device', 120)
  from (
    select value as e from jsonb_array_elements(p_events) with ordinality as x(value, n)
     where jsonb_typeof(value) = 'object'
       and value ->> 'level' in ('info', 'warn', 'error', 'fatal')
       and coalesce(value ->> 'event', '') <> ''
       and (not v_full or value ->> 'level' <> 'info')
     order by n
     limit least(100, v_room)
  ) s
  cross join lateral (select public.safe_timestamptz(e ->> 'at') as at) t;
  get diagnostics v_count = row_count;
  if v_user is null then
    update public.log_senders set events = events + v_count where sender = v_sender and hour = v_hour;
  end if;
  return v_count;
end $$;

-- ------------------------------------------------------ what the shop pays
-- The owner's, like its subscriptions: an employee doesn't read the amount or the transfers.
alter policy shop_fees_of_the_shop on public.shop_fees
  using (public.i_own_shop(shop_id) or (select public.is_admin()));
alter policy fee_transfers_own_or_admin on public.fee_transfers
  using (courier_id = auth.uid() or public.i_own_shop(shop_id) or (select public.is_admin()));

-- ------------------------------------------------------ Relay
-- Ending the link ends a ticket that was shown and not used yet, too.
create or replace function public.remove_relay_key() returns void
language plpgsql security definer set search_path = '' as $$
declare v_shop uuid := public.my_owned_shop();
begin
  delete from public.relay_pairings where shop_id = v_shop;
  delete from public.shop_relays where shop_id = v_shop;
end $$;

create or replace function public.remove_admin_relay_key() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_super_admin() then raise exception 'super_admin_only' using errcode = '42501'; end if;
  delete from public.relay_pairings where shop_id is null;
  delete from public.admin_relay where only_row;
end $$;

-- ------------------------------------------------------ transfers nobody confirmed
-- The admin's list of customers' transfers holds the last week, and now also every older one whose money is
-- still open, with its state. Who counts as holding cash is as before.
select pg_temp.patch('public.admin_shop_transfers()',
  'where t.sent_at > now() - interval ''7 days''',
  'where t.sent_at > now() - interval ''7 days''
        or (m.order_id is not null and m.received_at is null and t.state not in (''confirmed'', ''refused''))');

-- ------------------------------------------------------ privileges
revoke execute on function public.may_add_courier_doc(text), public.may_add_fee_file(), public.request_sender()
from anon, authenticated, public;
-- The storage policies ask these as the person who uploads. They answer about the caller only.
grant execute on function public.may_add_courier_doc(text), public.may_add_fee_file() to authenticated;
