-- Core: zones, settings, profiles, shops, subscriptions, couriers, day passes.

create schema if not exists extensions;
create extension if not exists postgis schema extensions;

create type public.user_role as enum ('shop', 'courier', 'admin');
create type public.shop_status as enum ('pending', 'active', 'suspended');
create type public.courier_status as enum ('pending', 'approved', 'suspended');
create type public.payment_method as enum ('cash', 'vodafone_cash', 'instapay', 'paymob');

-- ---------------------------------------------------------------- zones
create table public.zones (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  boundary extensions.geography(multipolygon, 4326),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- ------------------------------------------------------------- settings
create table public.app_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);
insert into public.app_settings (key, value) values
  ('dispatch_radius_m', '3000'),
  ('dispatch_wide_radius_m', '5000'),
  ('dispatch_widen_after_s', '180'),
  ('ping_store_interval_s', '30'),
  ('ping_retention_days', '90'),
  ('subscription_warning_days', '5');

create function public.setting_int(p_key text) returns integer
language sql stable security definer set search_path = '' as $$
  select (value #>> '{}')::integer from public.app_settings where key = p_key
$$;

-- ------------------------------------------------------------- profiles
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  phone text,
  full_name text not null default '',
  role public.user_role not null,
  created_at timestamptz not null default now()
);

create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')
$$;

-- New auth user -> profile. Sign-up may ask for 'courier'; anything else is 'shop'.
-- Admins are promoted by hand (SQL / service role), never from sign-up metadata.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, phone, full_name, role)
  values (
    new.id,
    new.phone,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    case when new.raw_user_meta_data ->> 'role' = 'courier'
         then 'courier'::public.user_role else 'shop'::public.user_role end
  );
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------- shops
create table public.shops (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references public.profiles (id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  category text not null default 'other',
  phone text,
  location extensions.geography(point, 4326) not null,
  address_text text not null default '',
  zone_id uuid not null references public.zones (id),
  status public.shop_status not null default 'pending',
  created_at timestamptz not null default now()
);
create index shops_zone_idx on public.shops (zone_id);

-- -------------------------------------------------------- subscriptions
create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops (id) on delete cascade,
  amount_egp numeric(10,2) not null check (amount_egp >= 0),
  starts_on date not null,
  ends_on date not null check (ends_on >= starts_on),
  method public.payment_method not null,
  recorded_by uuid references public.profiles (id),
  created_at timestamptz not null default now()
);
create index subscriptions_shop_idx on public.subscriptions (shop_id, ends_on desc);

create function public.cairo_today() returns date
language sql stable as $$ select (now() at time zone 'Africa/Cairo')::date $$;

create function public.shop_has_active_subscription(p_shop uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.subscriptions
    where shop_id = p_shop and public.cairo_today() between starts_on and ends_on
  )
$$;

-- ------------------------------------------------------------- couriers
create table public.couriers (
  id uuid primary key references public.profiles (id) on delete cascade,
  plate_number text not null default '',
  national_id_path text,
  license_path text,
  zone_id uuid references public.zones (id),
  status public.courier_status not null default 'pending',
  is_available boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.courier_day_passes (
  id uuid primary key default gen_random_uuid(),
  courier_id uuid not null references public.couriers (id) on delete cascade,
  pass_date date not null,
  amount_egp numeric(10,2) not null check (amount_egp >= 0),
  method public.payment_method not null default 'cash',
  recorded_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  unique (courier_id, pass_date)
);

create function public.courier_has_day_pass(p_courier uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.courier_day_passes
    where courier_id = p_courier and pass_date = public.cairo_today()
  )
$$;

-- ------------------------------------------------------------- privileges
-- Clients read through RLS; they write only through the functions in later migrations,
-- except the narrow self-registration inserts granted below.
revoke all on public.zones, public.app_settings, public.profiles, public.shops,
  public.subscriptions, public.couriers, public.courier_day_passes from anon, authenticated;
grant select on public.zones, public.app_settings, public.profiles, public.shops,
  public.subscriptions, public.couriers, public.courier_day_passes to authenticated;
grant update (full_name) on public.profiles to authenticated;

alter table public.zones enable row level security;
alter table public.app_settings enable row level security;
alter table public.profiles enable row level security;
alter table public.shops enable row level security;
alter table public.subscriptions enable row level security;
alter table public.couriers enable row level security;
alter table public.courier_day_passes enable row level security;

create policy zones_read on public.zones for select to authenticated using (true);
create policy settings_read on public.app_settings for select to authenticated using (true);

create policy profiles_self_or_admin on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_admin());
create policy profiles_update_self on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create policy shops_owner_or_admin on public.shops for select to authenticated
  using (owner_id = auth.uid() or public.is_admin());

create policy subscriptions_owner_or_admin on public.subscriptions for select to authenticated
  using (public.is_admin() or exists (
    select 1 from public.shops s where s.id = shop_id and s.owner_id = auth.uid()));

create policy couriers_self_or_admin on public.couriers for select to authenticated
  using (id = auth.uid() or public.is_admin());

create policy day_passes_self_or_admin on public.courier_day_passes for select to authenticated
  using (courier_id = auth.uid() or public.is_admin());

revoke execute on function public.handle_new_user() from anon, authenticated, public;
