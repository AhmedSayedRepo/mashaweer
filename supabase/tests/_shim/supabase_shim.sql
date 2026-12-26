-- Local-only stand-in for the parts of Supabase our migrations rely on.
-- Real Supabase projects already have all of this; never apply it there.

create role anon nologin noinherit;
create role authenticated nologin noinherit;
create role service_role nologin noinherit bypassrls;
-- The user that Supabase Auth itself connects as.
create role supabase_auth_admin login noinherit;

create schema if not exists extensions;
create extension if not exists postgis schema extensions;
create extension if not exists pgtap schema extensions;
grant usage on schema extensions to public;
alter database postgres set search_path = "$user", public, extensions;

create schema auth;
grant usage on schema auth to anon, authenticated, service_role;

create table auth.users (
  id uuid primary key default gen_random_uuid(),
  phone text unique,
  phone_confirmed_at timestamptz,
  email text unique,
  email_confirmed_at timestamptz,
  encrypted_password text default '',
  confirmation_token text default '',
  confirmation_sent_at timestamptz,
  recovery_token text default '',
  reauthentication_token text default '',
  phone_change text default '',
  phone_change_token text default '',
  phone_change_sent_at timestamptz,
  email_change text default '',
  email_change_token_new text default '',
  email_change_token_current text default '',
  email_change_confirm_status smallint default 0,
  email_change_sent_at timestamptz,
  raw_user_meta_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  last_sign_in_at timestamptz
);

create function auth.uid() returns uuid
language sql stable as $$
  select nullif(
    coalesce(
      current_setting('request.jwt.claim.sub', true),
      (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
    ), '')::uuid
$$;

create function auth.jwt() returns jsonb
language sql stable as $$ select nullif(current_setting('request.jwt.claims', true), '')::jsonb $$;

-- Second steps of sign-in. Users never read this table themselves.
create table auth.mfa_factors (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  status text not null
);

create table auth.sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade
);
create table auth.identities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  provider text not null,
  identity_data jsonb not null default '{}'::jsonb
);
create table auth.one_time_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade
);
grant usage on schema auth to supabase_auth_admin;
grant all on all tables in schema auth to supabase_auth_admin;

-- Supabase Vault: the same calls, without the encryption. Closed to the API roles, as there.
create schema vault;
create table vault.secrets (
  id uuid primary key default gen_random_uuid(), name text unique, description text not null default '', secret text not null
);
create view vault.decrypted_secrets as select id, name, description, secret as decrypted_secret from vault.secrets;
create function vault.create_secret(new_secret text, new_name text default null, new_description text default '')
returns uuid language sql as $$ insert into vault.secrets (secret, name, description) values (new_secret, new_name, new_description) returning id $$;
create function vault.update_secret(secret_id uuid, new_secret text default null, new_name text default null, new_description text default null)
returns void language sql as $$
  update vault.secrets set secret = coalesce(new_secret, secret), name = coalesce(new_name, name),
    description = coalesce(new_description, description) where id = secret_id
$$;

-- Supabase's default privileges on public: API roles get everything,
-- so every migration must revoke what it does not want exposed.
grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;

-- Supabase Storage: just the tables and helper our policies use.
create schema storage;
grant usage on schema storage to anon, authenticated, service_role;
create table storage.buckets (
  id text primary key, name text not null, public boolean default false,
  file_size_limit bigint, allowed_mime_types text[]
);
create table storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text references storage.buckets (id),
  name text not null,
  owner uuid,
  created_at timestamptz default now(),
  unique (bucket_id, name)
);
alter table storage.objects enable row level security;
grant all on storage.objects to anon, authenticated, service_role;
grant select on storage.buckets to anon, authenticated, service_role;
create function storage.foldername(name text) returns text[]
language sql immutable as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;

-- Test helpers
create schema tests;
grant usage on schema tests to public;

-- As Auth does it: the account is made when a code is asked for, and its number is confirmed by the code.
create function tests.create_user(p_phone text, p_role text default 'shop')
returns uuid language plpgsql security definer as $$
declare v_id uuid;
begin
  insert into auth.users (phone, raw_user_meta_data)
  values (p_phone, jsonb_build_object('role', p_role, 'full_name', 'User ' || p_phone))
  returning id into v_id;
  update auth.users set phone_confirmed_at = now() where id = v_id;
  return v_id;
end $$;

create function tests.login_as(p_user uuid) returns void
language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', p_user::text, true);
  execute 'set local role authenticated';
end $$;

create function tests.logout() returns void
language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claim.sub', '', true);
end $$;

grant execute on all functions in schema tests to public;
