-- A shop, a courier or an employee is known by their number, so the number counts only once a code proved it.
-- Supabase Auth makes the account when a code is asked for and marks the number confirmed when the code is
-- typed: from here on whatever waits for a number (what the admin added, a shop's invitation) is given at
-- that second moment. These accounts sign in with codes only, and only the admin changes their number.

-- ------------------------------------------------------ the first request, and the first code
-- What the admin added for a number, given to its account: the role, and a courier's name and papers.
create function public.claim_account_invite(p_user uuid, p_phone text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_invite public.account_invites;
begin
  select * into v_invite from public.account_invites where phone = public.phone_digits(p_phone) for update;
  if not found or exists (select 1 from public.shops where owner_id = p_user) or exists (select 1 from public.couriers where id = p_user)
     or exists (select 1 from public.shop_staff where user_id = p_user) then
    return;
  end if;
  update public.profiles
     set role = v_invite.role, full_name = case when v_invite.role = 'courier' then v_invite.name else full_name end
   where id = p_user and role <> 'admin';
  -- A shop's stays until its owner registers it, standing in the shop.
  if not found or v_invite.role <> 'courier' then return; end if;
  insert into public.couriers (id, plate_number, zone_id, status)
  values (p_user, v_invite.plate_number, v_invite.zone_id,
          case when v_invite.approved then 'approved' else 'pending' end::public.courier_status);
  delete from public.account_invites where id = v_invite.id;
end $$;

-- As before, but the invitation waits for the code, and a name that came with a number is not kept: whoever
-- registers with it writes their own. An admin's account has an email and no number, and keeps its name.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_role public.user_role;
begin
  select role into v_role from public.account_invites where phone = public.phone_digits(new.phone);
  insert into public.profiles (id, phone, full_name, role)
  values (
    new.id,
    new.phone,
    case when coalesce(new.phone, '') = '' then left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 80) else '' end,
    coalesce(v_role, case when new.raw_user_meta_data ->> 'role' = 'courier'
         then 'courier'::public.user_role else 'shop'::public.user_role end)
  );
  if new.phone_confirmed_at is not null then perform public.claim_account_invite(new.id, new.phone); end if;
  return new;
end $$;

create function public.phone_confirmed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.claim_account_invite(new.id, new.phone);
  return null;
end $$;
create trigger users_phone_confirmed after update on auth.users
  for each row when (old.phone_confirmed_at is null and new.phone_confirmed_at is not null and new.phone is not null)
  execute function public.phone_confirmed();

-- ------------------------------------------------------ codes only
-- Accounts with a number have no password. The first code clears whatever the account was made with, and
-- one set later is not kept. Auth itself doesn't change the number or add an email either: the admin's
-- functions do, and they don't come in as Auth's own database user. Admins have no number here.
create function public.keep_phone_sign_in() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(new.email, '') = '' and old.phone_confirmed_at is null and new.phone_confirmed_at is not null then
    new.encrypted_password := '';
  end if;
  if session_user <> 'supabase_auth_admin' or coalesce(old.phone, '') = ''
     or not exists (select 1 from public.profiles where id = old.id and role in ('shop', 'courier')) then
    return new;
  end if;
  if new.phone is distinct from old.phone
     or (coalesce(new.email, '') <> '' and new.email is distinct from old.email)
     or (coalesce(new.phone_change, '') <> '' and new.phone_change is distinct from old.phone_change)
     or (coalesce(new.email_change, '') <> '' and new.email_change is distinct from old.email_change) then
    raise exception 'sign_in_is_the_admins' using errcode = '42501';
  end if;
  if new.phone_confirmed_at is not null then new.encrypted_password := ''; end if;
  return new;
end $$;
create trigger users_keep_phone_sign_in before update on auth.users
  for each row when (old.phone is not null or new.phone is not null) execute function public.keep_phone_sign_in();

-- The accounts that are there already.
update auth.users u set encrypted_password = ''
  from public.profiles p
 where p.id = u.id and p.role in ('shop', 'courier') and coalesce(u.phone, '') <> '' and coalesce(u.email, '') = ''
   and u.phone_confirmed_at is not null and coalesce(u.encrypted_password, '') <> '';

-- A name that came with a number nobody proved yet.
update public.profiles p set full_name = ''
  from auth.users u
 where u.id = p.id and p.role in ('shop', 'courier') and coalesce(u.phone, '') <> '' and u.phone_confirmed_at is null and p.full_name <> ''
   and not exists (select 1 from public.shops where owner_id = p.id) and not exists (select 1 from public.couriers where id = p.id);

-- ------------------------------------------------------ what a number opens
-- The caller's number, in digits, once a code proved it. Null for an account without one.
create function public.my_proven_phone() returns text
language sql stable security definer set search_path = '' as $$
  select nullif(public.phone_digits(p.phone), '')
    from public.profiles p join auth.users u on u.id = p.id
   where p.id = auth.uid() and u.phone_confirmed_at is not null
     and public.phone_digits(u.phone) = public.phone_digits(p.phone)
$$;

create or replace function public.my_shop_invites() returns table (id uuid, shop_name text)
language sql stable security definer set search_path = '' as $$
  select t.id, s.name
    from public.profiles p
    join public.shop_staff t on t.phone = public.my_proven_phone() and t.user_id is null
    join public.shops s on s.id = t.shop_id
   where p.id = auth.uid() and p.role = 'shop' and public.my_shop_id() is null
   order by t.created_at
$$;

create or replace function public.my_account_invite() returns table (name text, category text, zone_id uuid)
language sql stable security definer set search_path = '' as $$
  select i.name, i.category, i.zone_id from public.profiles p
    join public.account_invites i on i.phone = public.my_proven_phone() and i.role = 'shop'
   where p.id = auth.uid() and p.role = 'shop'
$$;

-- A real place on the map. NaN and a missing number are not.
create function public.valid_point(p_lat double precision, p_lng double precision) returns boolean
language sql immutable set search_path = '' as $$
  select (p_lat between -90 and 90 and p_lng between -180 and 180) is true
$$;

-- As before, plus: only with a proven number, a real point, and no more text than the admin may write.
create or replace function public.register_shop(
  p_name text, p_category text, p_lng double precision, p_lat double precision,
  p_address text, p_zone uuid, p_phone text default null
) returns public.shops
language plpgsql security definer set search_path = '' as $$
declare v_shop public.shops; v_approved boolean; v_phone text := public.my_proven_phone();
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and role = 'shop') then
    raise exception 'not_a_shop_account' using errcode = '42501';
  end if;
  if v_phone is null then raise exception 'phone_not_confirmed' using errcode = 'P0001'; end if;
  if not public.valid_point(p_lat, p_lng) then raise exception 'invalid_location' using errcode = 'P0001'; end if;
  delete from public.account_invites i where i.role = 'shop' and i.phone = v_phone
  returning i.approved into v_approved;
  insert into public.shops (owner_id, name, category, phone, location, address_text, zone_id, status)
  values (auth.uid(), left(trim(p_name), 80), coalesce(nullif(left(trim(p_category), 40), ''), 'other'), left(p_phone, 20),
          extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography,
          left(coalesce(p_address, ''), 300), p_zone,
          case when v_approved then 'active' else 'pending' end::public.shop_status)
  returning * into v_shop;
  return v_shop;
end $$;

create or replace function public.register_courier(p_plate text, p_zone uuid)
returns public.couriers
language plpgsql security definer set search_path = '' as $$
declare v_courier public.couriers;
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and role = 'courier') then
    raise exception 'not_a_courier_account' using errcode = '42501';
  end if;
  if public.my_proven_phone() is null then raise exception 'phone_not_confirmed' using errcode = 'P0001'; end if;
  insert into public.couriers (id, plate_number, zone_id)
  values (auth.uid(), left(trim(coalesce(p_plate, '')), 20), p_zone)
  returning * into v_courier;
  return v_courier;
end $$;

-- The first request for a code says which app it came from, and the account keeps that. Whoever proved the
-- number says it again here if it is not so, while nothing is registered; what the admin chose stays.
-- Returns what the account is now.
create function public.choose_account_type(p_role text) returns public.user_role
language plpgsql security definer set search_path = '' as $$
declare v_role public.user_role; v_phone text := public.my_proven_phone();
begin
  select role into v_role from public.profiles where id = auth.uid() for update;
  if not found then raise exception 'not_signed_in' using errcode = '42501'; end if;
  if p_role is null or p_role not in ('shop', 'courier') then raise exception 'invalid_account' using errcode = 'P0001'; end if;
  if v_role = 'admin' then raise exception 'cannot_change_admin' using errcode = 'P0001'; end if;
  if v_phone is null then raise exception 'phone_not_confirmed' using errcode = 'P0001'; end if;
  if v_role::text = p_role or exists (select 1 from public.account_invites where phone = v_phone) then return v_role; end if;
  if exists (select 1 from public.shops where owner_id = auth.uid()) or exists (select 1 from public.couriers where id = auth.uid())
     or exists (select 1 from public.shop_staff where user_id = auth.uid()) then
    raise exception 'account_has_records' using errcode = 'P0001';
  end if;
  update public.profiles set role = p_role::public.user_role where id = auth.uid() returning role into v_role;
  return v_role;
end $$;

create or replace function pg_temp.patch(p_function regprocedure, p_from text, p_to text) returns void
language plpgsql as $$
declare v_old text := pg_get_functiondef(p_function); v_new text := replace(v_old, p_from, p_to);
begin
  if v_new = v_old then raise exception 'nothing to change in %', p_function; end if;
  execute v_new;
end $$;

-- A courier who only asked for a code, and never typed one, waits like someone who was never seen.
select pg_temp.patch('public.admin_add_account(public.user_role, text, text, uuid, text, text, boolean)',
  '    if p_role = ''courier'' then
      insert into public.couriers',
  '    if p_role = ''courier'' and exists (select 1 from auth.users where id = v_user and phone_confirmed_at is not null) then
      insert into public.couriers');

-- ------------------------------------------------------ closing an account's sign-in
-- Every way in that was open before now: sessions, codes and changes on their way, a password, an email,
-- a second step. The number stays as the caller left it.
create function public.close_sign_in(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.push_tokens where user_id = p_user;
  delete from auth.mfa_factors where user_id = p_user;
  if to_regclass('auth.one_time_tokens') is not null then execute 'delete from auth.one_time_tokens where user_id = $1' using p_user; end if;
  delete from auth.identities where user_id = p_user and provider <> 'phone';
  delete from auth.sessions where user_id = p_user;
  update auth.users
     set encrypted_password = '', email = null, email_confirmed_at = null,
         confirmation_token = '', confirmation_sent_at = null, recovery_token = '', reauthentication_token = '',
         phone_change = '', phone_change_token = '', phone_change_sent_at = null,
         email_change = '', email_change_token_new = '', email_change_token_current = '', email_change_confirm_status = 0,
         email_change_sent_at = null
   where id = p_user;
end $$;

-- As before, plus: the number that Auth itself has counts too, so an account whose two numbers differ is put
-- right by saving it, and every other way in closes with the old number.
create or replace function public.change_login_phone(p_user uuid, p_phone text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_phone text := public.phone_digits(p_phone); v_old text; v_auth text;
begin
  select ltrim(phone, '+') into v_old from public.profiles where id = p_user and phone is not null for update;
  if not found then raise exception 'user_not_found' using errcode = 'P0002'; end if;
  select public.phone_digits(phone) into v_auth from auth.users where id = p_user;
  if v_phone = v_old and v_phone = v_auth then return; end if;
  if v_phone !~ '^201[0125][0-9]{8}$' then raise exception 'invalid_account' using errcode = 'P0001'; end if;
  if public.phone_is_taken(v_phone, p_user) then raise exception 'phone_in_use' using errcode = 'P0001'; end if;
  if exists (select 1 from public.orders where status in ('requested', 'accepted', 'picked_up')
              and (courier_id = p_user or shop_id in (select id from public.shops where owner_id = p_user))) then
    raise exception 'account_has_open_orders' using errcode = 'P0001';
  end if;
  update public.profiles set phone = v_phone where id = p_user;
  update public.shops set phone = null where owner_id = p_user and v_phone <> v_old and ltrim(phone, '+') = v_old;
  update auth.users set phone = v_phone where id = p_user;
  update auth.identities set identity_data = identity_data || jsonb_build_object('phone', v_phone) where user_id = p_user and provider = 'phone';
  perform public.close_sign_in(p_user);
end $$;

select pg_temp.patch('public.admin_erase_user(uuid)',
  'raw_user_meta_data = ''{}''::jsonb where id = p_user;',
  'raw_user_meta_data = ''{}''::jsonb where id = p_user;
  perform public.close_sign_in(p_user);');

-- ------------------------------------------------------ privileges
revoke execute on function public.claim_account_invite(uuid, text), public.phone_confirmed(), public.keep_phone_sign_in(),
  public.my_proven_phone(), public.valid_point(double precision, double precision), public.close_sign_in(uuid),
  public.choose_account_type(text)
from anon, authenticated, public;
grant execute on function public.choose_account_type(text) to authenticated;
