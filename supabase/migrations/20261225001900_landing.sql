-- The landing page: asking to join, and the newest APK of each app.

-- ------------------------------------------------------ asking to join
-- Someone who isn't a user yet left their name and number. The row goes away when an admin answers:
-- accepting adds the account (admin_add_account), refusing only deletes it.
create table public.signup_requests (
  id uuid primary key default gen_random_uuid(),
  role public.user_role not null check (role in ('shop', 'courier')),
  name text not null check (length(name) between 2 and 80),
  phone text not null unique check (phone ~ '^201[0125][0-9]{8}$'),
  area text not null default '' check (length(area) <= 80),
  created_at timestamptz not null default now()
);
revoke all on public.signup_requests from anon, authenticated;
grant select on public.signup_requests to authenticated;
alter table public.signup_requests enable row level security;
create policy signup_requests_admin on public.signup_requests for select to authenticated using ((select public.is_admin()));

create trigger signup_requests_admin_log after delete on public.signup_requests
  for each row execute function public.log_admin_action('role');

-- Who asked lately, only to slow down a flood. A day old goes with the next request.
create table public.signup_attempts (
  ip text not null,
  at timestamptz not null default now()
);
create index signup_attempts_at on public.signup_attempts (at);
revoke all on public.signup_attempts from anon, authenticated;
alter table public.signup_attempts enable row level security;

-- Anyone can call this. It answers the same whether or not the number is known, so it can't be used
-- to find out who has an account. p_website is a field people don't see: only a bot fills it.
create function public.request_signup(p_role text, p_name text, p_phone text, p_area text default '', p_website text default '') returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_name text := regexp_replace(trim(coalesce(p_name, '')), '\s+', ' ', 'g');
  v_phone text := ltrim(trim(coalesce(p_phone, '')), '+');
  -- Cloudflare, in front of Supabase, sets this one; a caller can't.
  v_ip text := coalesce(nullif(current_setting('request.headers', true), '')::json ->> 'cf-connecting-ip', '');
begin
  if coalesce(p_role, '') not in ('shop', 'courier') or length(v_name) not between 2 and 80 or v_phone !~ '^201[0125][0-9]{8}$' then
    raise exception 'invalid_signup' using errcode = 'P0001';
  end if;
  if coalesce(p_website, '') <> '' then return; end if;

  -- One at a time, so that the counts hold.
  perform pg_advisory_xact_lock(hashtext('request_signup'));
  delete from public.signup_attempts where at < now() - interval '1 day';
  -- Many phones share one address on Egyptian mobile networks, so the limit for one is not tight.
  if (select count(*) from public.signup_attempts where ip = v_ip and v_ip <> '') >= 20
     or (select count(*) from public.signup_attempts where at > now() - interval '1 hour') >= 60
     or (select count(*) from public.signup_requests) >= 500 then
    raise exception 'too_many_signups' using errcode = 'P0001';
  end if;
  insert into public.signup_attempts (ip) values (v_ip);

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

create function public.admin_delete_signup(p_request uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admin_only' using errcode = '42501'; end if;
  delete from public.signup_requests where id = p_request;
  if not found then raise exception 'user_not_found' using errcode = 'P0002'; end if;
end $$;

-- A request is answered once its number is added or registers by itself.
create function public.close_signup_request() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_phone text;
begin
  if tg_table_name = 'account_invites' then v_phone := to_jsonb(new) ->> 'phone';
  else
    select ltrim(phone, '+') into v_phone from public.profiles
     where id = (to_jsonb(new) ->> case when tg_table_name = 'shops' then 'owner_id' else 'id' end)::uuid;
  end if;
  delete from public.signup_requests where phone = v_phone;
  return new;
end $$;
create trigger account_invites_close_signup after insert on public.account_invites for each row execute function public.close_signup_request();
create trigger couriers_close_signup after insert on public.couriers for each row execute function public.close_signup_request();
create trigger shops_close_signup after insert on public.shops for each row execute function public.close_signup_request();

-- ------------------------------------------------------ the newest APK of each app
-- Written only by the publish-apk function, after a build on GitHub.
create table public.app_releases (
  id uuid primary key default gen_random_uuid(),
  app text not null check (app in ('shop', 'courier', 'admin-mobile')),
  version text not null check (length(version) between 1 and 40),
  build integer not null check (build > 0),
  url text not null check (url ~ '^https://'),
  size_bytes bigint,
  -- Set when the file is on Expo, which deletes it after two weeks; null when the file is ours.
  expires_at timestamptz,
  created_at timestamptz not null default now()
);
create index app_releases_newest on public.app_releases (app, created_at desc);
revoke all on public.app_releases from anon, authenticated;
alter table public.app_releases enable row level security;

-- The page and the dashboard read it here. The admin app shows only for an admin.
create function public.latest_apps() returns table (app text, version text, build integer, url text, size_bytes bigint, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select distinct on (r.app) r.app, r.version, r.build, r.url, r.size_bytes, r.created_at
    from public.app_releases r
   where (r.app in ('shop', 'courier') or public.is_admin()) and (r.expires_at is null or r.expires_at > now())
   order by r.app, r.created_at desc
$$;

do $$
begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public, allowed_mime_types)
    values ('apks', 'apks', true, array['application/vnd.android.package-archive']) on conflict (id) do nothing;
  end if;
end $$;

revoke execute on function public.request_signup(text, text, text, text, text), public.admin_delete_signup(uuid), public.close_signup_request(), public.latest_apps()
  from anon, authenticated, public;
grant execute on function public.request_signup(text, text, text, text, text), public.latest_apps() to anon, authenticated;
grant execute on function public.admin_delete_signup(uuid) to authenticated;
