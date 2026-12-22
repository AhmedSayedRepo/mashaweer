-- The admin adds, edits and removes what the dashboard shows.
-- Adding a person saves their phone number: the account itself is made by their first sign-in, so
-- nobody gets an account on a number they have not proven.

create table public.account_invites (
  id uuid primary key default gen_random_uuid(),
  role public.user_role not null check (role in ('shop', 'courier')),
  phone text not null unique check (phone ~ '^201[0125][0-9]{8}$'),
  -- The courier's name, or the shop's.
  name text not null check (length(name) between 1 and 80),
  plate_number text not null default '',
  category text not null default '',
  zone_id uuid not null references public.zones (id),
  approved boolean not null default true,
  created_at timestamptz not null default now()
);
revoke all on public.account_invites from anon, authenticated;
grant select on public.account_invites to authenticated;
alter table public.account_invites enable row level security;
create policy account_invites_admin on public.account_invites for select to authenticated using ((select public.is_admin()));
-- Without the name or number: this row's id leads nowhere once the account is erased.
create trigger account_invites_admin_log after insert or delete on public.account_invites
  for each row execute function public.log_admin_action('role');

create function public.phone_digits(p_phone text) returns text
language sql immutable set search_path = '' as $$ select ltrim(trim(coalesce(p_phone, '')), '+') $$;

create function public.phone_is_taken(p_phone text, p_except uuid default null) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from auth.users where ltrim(phone, '+') = p_phone and id is distinct from p_except)
      or exists (select 1 from public.profiles where ltrim(phone, '+') = p_phone and id is distinct from p_except)
      or exists (select 1 from public.account_invites where phone = p_phone)
$$;

-- ------------------------------------------------------ adding
-- Returns the account when it exists already, or null while it waits for a first sign-in.
create function public.admin_add_account(
  p_role public.user_role, p_phone text, p_name text, p_zone uuid,
  p_plate text default '', p_category text default '', p_approved boolean default true
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_phone text := public.phone_digits(p_phone);
  v_name text := trim(coalesce(p_name, ''));
  v_plate text := left(trim(coalesce(p_plate, '')), 20);
  v_user uuid;
begin
  if not public.is_admin() then raise exception 'admin_only' using errcode = '42501'; end if;
  if p_role is null or p_role not in ('shop', 'courier') or v_phone !~ '^201[0125][0-9]{8}$' or length(v_name) not between 1 and 80
     or not exists (select 1 from public.zones where id = p_zone) then
    raise exception 'invalid_account' using errcode = 'P0001';
  end if;

  -- Someone who signed in, or only asked for a code, and registered nothing.
  select p.id into v_user from public.profiles p
   where ltrim(p.phone, '+') = v_phone and p.role in ('shop', 'courier')
     and not exists (select 1 from public.shops where owner_id = p.id)
     and not exists (select 1 from public.couriers where id = p.id)
     and not exists (select 1 from public.shop_staff where user_id = p.id)
   for update;
  if public.phone_is_taken(v_phone, v_user) then raise exception 'phone_in_use' using errcode = 'P0001'; end if;

  if v_user is not null then
    update public.profiles set role = p_role, full_name = case when p_role = 'courier' then v_name else full_name end where id = v_user;
    if p_role = 'courier' then
      insert into public.couriers (id, plate_number, zone_id, status)
      values (v_user, v_plate, p_zone, case when p_approved then 'approved' else 'pending' end::public.courier_status);
      return v_user;
    end if;
  end if;
  insert into public.account_invites (role, phone, name, plate_number, category, zone_id, approved)
  values (p_role, v_phone, v_name, v_plate, left(trim(coalesce(p_category, '')), 40), p_zone, coalesce(p_approved, false));
  return null;
end $$;

create function public.admin_delete_invite(p_invite uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admin_only' using errcode = '42501'; end if;
  delete from public.account_invites where id = p_invite;
  if not found then raise exception 'user_not_found' using errcode = 'P0002'; end if;
end $$;

-- As before, plus: a number the admin added gets the role the admin chose, whichever app it opens.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_invite public.account_invites;
begin
  select * into v_invite from public.account_invites where phone = ltrim(new.phone, '+');
  insert into public.profiles (id, phone, full_name, role)
  values (
    new.id,
    new.phone,
    case when v_invite.role = 'courier' then v_invite.name else coalesce(new.raw_user_meta_data ->> 'full_name', '') end,
    coalesce(v_invite.role, case when new.raw_user_meta_data ->> 'role' = 'courier'
         then 'courier'::public.user_role else 'shop'::public.user_role end)
  );
  if v_invite.role = 'courier' then
    insert into public.couriers (id, plate_number, zone_id, status)
    values (new.id, v_invite.plate_number, v_invite.zone_id,
            case when v_invite.approved then 'approved' else 'pending' end::public.courier_status);
    delete from public.account_invites where id = v_invite.id;
  end if;
  return new;
end $$;

-- A shop needs its place on the map, so its owner still fills the form, standing in the shop.
create function public.my_account_invite() returns table (name text, category text, zone_id uuid)
language sql stable security definer set search_path = '' as $$
  select i.name, i.category, i.zone_id from public.profiles p
    join public.account_invites i on i.phone = ltrim(p.phone, '+') and i.role = 'shop'
   where p.id = auth.uid() and p.role = 'shop'
$$;

create or replace function public.register_shop(
  p_name text, p_category text, p_lng double precision, p_lat double precision,
  p_address text, p_zone uuid, p_phone text default null
) returns public.shops
language plpgsql security definer set search_path = '' as $$
declare v_shop public.shops; v_approved boolean;
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and role = 'shop') then
    raise exception 'not_a_shop_account' using errcode = '42501';
  end if;
  delete from public.account_invites i using public.profiles p
   where p.id = auth.uid() and i.role = 'shop' and i.phone = ltrim(p.phone, '+')
  returning i.approved into v_approved;
  insert into public.shops (owner_id, name, category, phone, location, address_text, zone_id, status)
  values (auth.uid(), p_name, coalesce(p_category, 'other'), p_phone,
          extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography,
          coalesce(p_address, ''), p_zone,
          case when v_approved then 'active' else 'pending' end::public.shop_status)
  returning * into v_shop;
  return v_shop;
end $$;

-- ------------------------------------------------------ editing
-- The number is how they sign in. Changing it moves the sign-in to the new number and signs the old
-- phone out, so it waits until no order is open. The same number changes nothing.
create function public.change_login_phone(p_user uuid, p_phone text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_phone text := public.phone_digits(p_phone); v_old text;
begin
  select ltrim(phone, '+') into v_old from public.profiles where id = p_user and phone is not null for update;
  if not found then raise exception 'user_not_found' using errcode = 'P0002'; end if;
  if v_phone = v_old then return; end if;
  if v_phone !~ '^201[0125][0-9]{8}$' then raise exception 'invalid_account' using errcode = 'P0001'; end if;
  if public.phone_is_taken(v_phone, p_user) then raise exception 'phone_in_use' using errcode = 'P0001'; end if;
  if exists (select 1 from public.orders where status in ('requested', 'accepted', 'picked_up')
              and (courier_id = p_user or shop_id in (select id from public.shops where owner_id = p_user))) then
    raise exception 'account_has_open_orders' using errcode = 'P0001';
  end if;
  update public.profiles set phone = v_phone where id = p_user;
  update public.shops set phone = null where owner_id = p_user and ltrim(phone, '+') = v_old;
  update auth.users set phone = v_phone where id = p_user;
  delete from public.push_tokens where user_id = p_user;
  if to_regclass('auth.identities') is not null then
    execute 'update auth.identities set identity_data = identity_data || jsonb_build_object(''phone'', $2) where user_id = $1 and provider = ''phone''' using p_user, v_phone;
  end if;
  if to_regclass('auth.sessions') is not null then
    execute 'delete from auth.sessions where user_id = $1' using p_user;
    -- A code already sent went to the old number: drop it, and don't make the new one wait a minute for its own.
    -- A password, had its old holder set one, would still open the account.
    execute 'update auth.users set confirmation_token = '''', confirmation_sent_at = null, encrypted_password = '''' where id = $1' using p_user;
  end if;
end $$;

create function public.admin_save_courier(p_courier uuid, p_name text, p_phone text, p_plate text, p_zone uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_name text := trim(coalesce(p_name, ''));
begin
  if not public.is_admin() then raise exception 'admin_only' using errcode = '42501'; end if;
  if not exists (select 1 from public.couriers where id = p_courier) then raise exception 'user_not_found' using errcode = 'P0002'; end if;
  if length(v_name) not between 1 and 80 or not exists (select 1 from public.zones where id = p_zone) then
    raise exception 'invalid_account' using errcode = 'P0001';
  end if;
  perform public.change_login_phone(p_courier, p_phone);
  update public.profiles set full_name = v_name where id = p_courier;
  update public.couriers set plate_number = left(trim(coalesce(p_plate, '')), 20), zone_id = p_zone where id = p_courier;
end $$;

create function public.admin_save_shop(p_shop uuid, p_name text, p_phone text, p_category text, p_address text, p_zone uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_name text := trim(coalesce(p_name, '')); v_owner uuid;
begin
  if not public.is_admin() then raise exception 'admin_only' using errcode = '42501'; end if;
  select owner_id into v_owner from public.shops where id = p_shop;
  if not found then raise exception 'user_not_found' using errcode = 'P0002'; end if;
  if length(v_name) not between 1 and 80 or not exists (select 1 from public.zones where id = p_zone) then
    raise exception 'invalid_account' using errcode = 'P0001';
  end if;
  perform public.change_login_phone(v_owner, p_phone);
  update public.shops
     set name = v_name, category = coalesce(nullif(left(trim(coalesce(p_category, '')), 40), ''), 'other'),
         address_text = left(trim(coalesce(p_address, '')), 300), zone_id = p_zone
   where id = p_shop;
end $$;

-- ------------------------------------------------------ removing
create function public.admin_delete_zone(p_zone uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admin_only' using errcode = '42501'; end if;
  begin
    delete from public.zones where id = p_zone;
    if not found then raise exception 'zone_not_found' using errcode = 'P0002'; end if;
  exception when foreign_key_violation then
    raise exception 'zone_in_use' using errcode = 'P0001';
  end;
end $$;

-- For one recorded by mistake. The admin log keeps what it was.
create function public.admin_delete_payment(p_kind text, p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admin_only' using errcode = '42501'; end if;
  if p_kind = 'subscription' then delete from public.subscriptions where id = p_id;
  elsif p_kind = 'day_pass' then delete from public.courier_day_passes where id = p_id;
  else raise exception 'payment_not_found' using errcode = 'P0002';
  end if;
  if not found then raise exception 'payment_not_found' using errcode = 'P0002'; end if;
end $$;

-- By the owner, by the employee who leaves, or by an admin.
create or replace function public.remove_shop_staff(p_staff uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.shop_staff where id = p_staff and (user_id = auth.uid() or public.i_own_shop(shop_id) or public.is_admin());
  if not found then raise exception 'staff_not_found' using errcode = 'P0002'; end if;
end $$;

-- ------------------------------------------------------ the shop's own customers
-- Null adds one. A new address drops the saved pin, which would send the courier to the old door.
create function public.save_shop_customer(p_customer uuid, p_phone text, p_name text, p_address text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_shop uuid := public.my_shop_id();
  v_name text := left(trim(coalesce(p_name, '')), 200);
  v_address text := left(trim(coalesce(p_address, '')), 500);
begin
  if v_shop is null then raise exception 'not_a_shop_account' using errcode = '42501'; end if;
  if coalesce(p_phone, '') !~ '^\+[0-9]{10,15}$' then raise exception 'invalid_customer' using errcode = 'P0001'; end if;
  begin
    if p_customer is null then
      insert into public.shop_customers (shop_id, phone, name, address) values (v_shop, p_phone, v_name, v_address);
    else
      update public.shop_customers
         set phone = p_phone, name = v_name, address = v_address,
             lat = case when address = v_address then lat end, lng = case when address = v_address then lng end, updated_at = now()
       where id = p_customer and shop_id = v_shop;
      if not found then raise exception 'customer_not_found' using errcode = 'P0002'; end if;
    end if;
  exception when unique_violation then
    raise exception 'customer_exists' using errcode = 'P0001';
  end;
end $$;

-- ------------------------------------------------------ on record
drop trigger profiles_admin_log on public.profiles;
create trigger profiles_admin_log after update or delete on public.profiles
  for each row execute function public.log_admin_action('role', 'full_name', 'phone');
drop trigger shops_admin_log on public.shops;
create trigger shops_admin_log after update or delete on public.shops
  for each row execute function public.log_admin_action('status', 'name', 'owner_id', 'category', 'address_text', 'zone_id');
drop trigger couriers_admin_log on public.couriers;
create trigger couriers_admin_log after update or delete on public.couriers
  for each row execute function public.log_admin_action('status', 'plate_number', 'zone_id');

-- Erasing an account takes the new columns out of the log too.
do $$
declare v_old text; v_new text;
begin
  select pg_get_functiondef('public.admin_erase_user(uuid)'::regprocedure) into v_old;
  v_new := replace(v_old, 'details - ''name'' - ''plate_number''', 'details - ''name'' - ''plate_number'' - ''full_name'' - ''phone'' - ''address_text''');
  if v_new = v_old then raise exception 'nothing to change in admin_erase_user'; end if;
  execute v_new;
end $$;

-- ------------------------------------------------------ privileges
revoke execute on function public.phone_digits(text), public.phone_is_taken(text, uuid), public.change_login_phone(uuid, text)
  from anon, authenticated, public;
revoke execute on function
  public.admin_add_account(public.user_role, text, text, uuid, text, text, boolean), public.admin_delete_invite(uuid),
  public.my_account_invite(), public.admin_save_courier(uuid, text, text, text, uuid),
  public.admin_save_shop(uuid, text, text, text, text, uuid), public.admin_delete_zone(uuid), public.admin_delete_payment(text, uuid),
  public.save_shop_customer(uuid, text, text, text)
from anon, public;
grant execute on function
  public.admin_add_account(public.user_role, text, text, uuid, text, text, boolean), public.admin_delete_invite(uuid),
  public.my_account_invite(), public.admin_save_courier(uuid, text, text, text, uuid),
  public.admin_save_shop(uuid, text, text, text, text, uuid), public.admin_delete_zone(uuid), public.admin_delete_payment(text, uuid),
  public.save_shop_customer(uuid, text, text, text)
to authenticated;
