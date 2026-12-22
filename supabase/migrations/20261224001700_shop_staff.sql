-- More than one person per shop. The owner adds an employee by phone number; whoever signs in with
-- that number is asked whether they work there, and then runs the shop's orders like the owner.
-- What the shop pays, its monthly totals and the list of employees stay with the owner.

create table public.shop_staff (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops (id) on delete cascade,
  phone text not null check (phone ~ '^201[0125][0-9]{8}$'),
  name text not null check (length(name) between 1 and 60),
  -- Empty until they join. One shop per person.
  user_id uuid unique references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (shop_id, phone)
);
create index shop_staff_phone_idx on public.shop_staff (phone) where user_id is null;
revoke all on public.shop_staff from anon, authenticated;
grant select on public.shop_staff to authenticated;
alter table public.shop_staff enable row level security;

create function public.my_shop_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select coalesce((select id from public.shops where owner_id = auth.uid()),
                  (select shop_id from public.shop_staff where user_id = auth.uid()))
$$;

create function public.i_own_shop(p_shop uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.shops where id = p_shop and owner_id = auth.uid())
$$;

create policy shop_staff_owner_self_or_admin on public.shop_staff for select to authenticated
  using (user_id = auth.uid() or public.i_own_shop(shop_id) or (select public.is_admin()));

-- ------------------------------------------------------ what the app loads
create function public.my_shop() returns setof public.shops
language sql stable security definer set search_path = '' rows 1 as $$
  select * from public.shops where id = public.my_shop_id()
$$;

-- Only the dates: the app needs them to say why ordering is closed, and the amounts are the owner's.
create function public.my_shop_subscription() returns table (starts_on date, ends_on date)
language sql stable security definer set search_path = '' as $$
  select s.starts_on, s.ends_on from public.subscriptions s
   where s.shop_id = public.my_shop_id() order by s.ends_on desc limit 1
$$;

-- ------------------------------------------------------ adding, joining, leaving
create function public.add_shop_staff(p_phone text, p_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_shop uuid; v_id uuid;
  v_phone text := ltrim(coalesce(p_phone, ''), '+');
  v_name text := left(trim(coalesce(p_name, '')), 60);
begin
  -- Locked so two sends at once cannot pass the limit.
  select id into v_shop from public.shops where owner_id = auth.uid() for update;
  if not found then raise exception 'not_a_shop_account' using errcode = '42501'; end if;
  if v_phone !~ '^201[0125][0-9]{8}$' or v_name = '' then raise exception 'invalid_staff' using errcode = 'P0001'; end if;
  if exists (select 1 from public.shop_staff where shop_id = v_shop and phone = v_phone)
     or exists (select 1 from public.profiles where id = auth.uid() and ltrim(phone, '+') = v_phone) then
    raise exception 'staff_exists' using errcode = 'P0001';
  end if;
  if (select count(*) from public.shop_staff where shop_id = v_shop) >= 10 then
    raise exception 'too_many_staff' using errcode = 'P0001';
  end if;
  insert into public.shop_staff (shop_id, phone, name) values (v_shop, v_phone, v_name) returning id into v_id;
  return v_id;
end $$;

-- The phone number was proven by the sign-in code, and a user cannot change it in their profile.
create function public.my_shop_invites() returns table (id uuid, shop_name text)
language sql stable security definer set search_path = '' as $$
  select t.id, s.name
    from public.profiles p
    join public.shop_staff t on t.phone = ltrim(p.phone, '+') and t.user_id is null
    join public.shops s on s.id = t.shop_id
   where p.id = auth.uid() and p.role = 'shop' and public.my_shop_id() is null
   order by t.created_at
$$;

create function public.accept_shop_invite(p_invite uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.profiles where id = auth.uid() for update;
  if not exists (select 1 from public.my_shop_invites() i where i.id = p_invite) then
    raise exception 'invite_not_found' using errcode = 'P0002';
  end if;
  update public.shop_staff set user_id = auth.uid() where id = p_invite and user_id is null;
  if not found then raise exception 'invite_not_found' using errcode = 'P0002'; end if;
end $$;

-- By the owner, or by the employee who leaves.
create function public.remove_shop_staff(p_staff uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.shop_staff where id = p_staff and (user_id = auth.uid() or public.i_own_shop(shop_id));
  if not found then raise exception 'staff_not_found' using errcode = 'P0002'; end if;
end $$;

create function public.refuse_shop_of_staff() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.profiles where id = new.owner_id for update;
  if exists (select 1 from public.shop_staff where user_id = new.owner_id) then
    raise exception 'already_in_a_shop' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger shops_not_for_staff before insert on public.shops for each row execute function public.refuse_shop_of_staff();

create function public.shop_push_tokens(p_shop uuid) returns text[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(t.token), '{}') from public.push_tokens t
   where t.user_id in (select owner_id from public.shops where id = p_shop
                       union all select user_id from public.shop_staff where shop_id = p_shop and user_id is not null)
$$;

-- ------------------------------------------------------ the functions that asked for the owner
-- Each changes in one expression only, so it is replaced in the function as it stands instead of
-- repeating fifteen bodies here. An expression that is not found stops the migration.
do $$
declare
  c record; v_old text; v_new text;
begin
  for c in
    select f.name, r.pattern, r.replacement
      from unnest(array['can_see_order', 'cancel_order', 'courier_serves_my_shop', 'create_order', 'import_shop_customers',
                        'my_shop_location', 'open_ticket', 'owns_shop', 'rate_courier', 'request_courier', 'shop_board',
                        'shop_order_map', 'shop_order_share', 'shop_tracks_courier']) f (name),
           (values ('\mowner_id = auth\.uid\(\)', 'id = public.my_shop_id()')) r (pattern, replacement)
    union all values
      ('notify_order_change', 'public\.user_push_tokens\(v_shop\.owner_id\)', 'public.shop_push_tokens(v_shop.id)'),
      ('admin_set_user_role', 'or exists \(select 1 from public\.couriers where id = p_user\)',
       'or exists (select 1 from public.couriers where id = p_user)
     or exists (select 1 from public.shop_staff where user_id = p_user)'),
      ('admin_erase_user', '  update public\.profiles set full_name',
       '  delete from public.shop_staff where user_id = p_user or shop_id = v_shop
     or phone = (select ltrim(phone, ''+'') from public.profiles where id = p_user);
  update public.profiles set full_name')
  loop
    select pg_get_functiondef(p.oid) into strict v_old from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = c.name;
    v_new := regexp_replace(v_old, c.pattern, c.replacement, 'g');
    if v_new = v_old then raise exception 'nothing to change in %', c.name; end if;
    execute v_new;
  end loop;
  -- Anything else that still asks for the owner does so on purpose.
  select string_agg(proname, ', ') into v_old from pg_proc
   where pronamespace = 'public'::regnamespace and prosrc ~ 'owner_id = auth\.uid\(\)'
     and proname not in ('my_shop_id', 'i_own_shop', 'add_shop_staff', 'shop_month_summary');
  if v_old is not null then raise exception 'still only for the owner: %', v_old; end if;
end $$;

-- ------------------------------------------------------ and the tables read directly
alter policy shops_owner_or_admin on public.shops using (id = public.my_shop_id() or public.is_admin());
alter policy contacts_visible on public.order_contacts using (exists (
  select 1 from public.orders o
   where o.id = order_id and (
     o.shop_id = public.my_shop_id()
     or public.is_admin()
     or (o.courier_id = auth.uid() and o.status in ('accepted', 'picked_up')))));
alter policy pings_visible on public.location_pings using (public.is_admin() or exists (
  select 1 from public.orders o where o.id = order_id and o.shop_id = public.my_shop_id()));
alter policy outbound_messages_admin_or_shop on public.outbound_messages using (public.is_admin() or exists (
  select 1 from public.orders o where o.id = order_id and o.shop_id = public.my_shop_id()));
alter policy courier_ratings_shop_or_admin on public.courier_ratings
  using ((select public.is_admin()) or shop_id = (select public.my_shop_id()));

-- The dashboard counted the shop's customers itself and always got 0, because only the shop may read
-- them. It gets the number and nothing else.
create function public.admin_shop_customer_count(p_shop uuid) returns integer
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admin_only' using errcode = '42501'; end if;
  return (select count(*)::integer from public.shop_customers where shop_id = p_shop);
end $$;

-- ------------------------------------------------------ privileges
revoke execute on function public.shop_push_tokens(uuid), public.refuse_shop_of_staff() from anon, authenticated, public;
revoke execute on function
  public.my_shop_id(), public.i_own_shop(uuid), public.my_shop(), public.my_shop_subscription(),
  public.add_shop_staff(text, text), public.my_shop_invites(), public.accept_shop_invite(uuid), public.remove_shop_staff(uuid),
  public.admin_shop_customer_count(uuid)
from anon, public;
grant execute on function
  public.my_shop_id(), public.i_own_shop(uuid), public.my_shop(), public.my_shop_subscription(),
  public.add_shop_staff(text, text), public.my_shop_invites(), public.accept_shop_invite(uuid), public.remove_shop_staff(uuid),
  public.admin_shop_customer_count(uuid)
to authenticated;
