-- A shop or a courier the admin gave an email gets a welcome mail when added, and every sign-in code
-- there too. The code still reaches the admin's list, so an account without an email signs in as before.
-- The account-mail function sends what is queued here, through the sender saved in the settings.

-- Keyed by the number people sign in with, so it can be set before the account exists. Only admins set
-- it: whoever reads this inbox can sign in to the account.
create table public.login_emails (
  phone text primary key check (phone ~ '^201[0125][0-9]{8}$'),
  email text not null check (length(email) <= 254 and email ~ '^[^[:space:]@<>,;]+@[^[:space:]@<>,;]+\.[^[:space:]@<>,;]+$'),
  updated_at timestamptz not null default now()
);
revoke all on public.login_emails from anon, authenticated;
alter table public.login_emails enable row level security;

-- No code is kept here: the function reads it from login_codes when it sends.
create table public.account_mails (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('welcome', 'code')),
  phone text not null,
  created_at timestamptz not null default now(),
  claimed_at timestamptz
);
create index account_mails_created_idx on public.account_mails (created_at);
revoke all on public.account_mails from anon, authenticated;
alter table public.account_mails enable row level security;

-- When a number changes hands, or an account is erased or deleted, its email goes: whoever has the
-- number next must not have their codes sent to the last person.
create function public.drop_login_email() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.login_emails where phone = ltrim(coalesce(old.phone, ''), '+');
  if tg_op = 'UPDATE' then delete from public.login_emails where phone = ltrim(coalesce(new.phone, ''), '+'); end if;
  return null;
end $$;
revoke execute on function public.drop_login_email() from anon, authenticated, public;
create trigger profiles_drop_login_email after update of phone on public.profiles
  for each row when (ltrim(old.phone, '+') is distinct from ltrim(new.phone, '+')) execute function public.drop_login_email();
create trigger users_drop_login_email after update of phone on auth.users
  for each row when (ltrim(old.phone, '+') is distinct from ltrim(new.phone, '+')) execute function public.drop_login_email();
create trigger users_deleted_drop_login_email after delete on auth.users
  for each row execute function public.drop_login_email();
-- An invite the admin takes back, before anyone signed in with the number.
create function public.drop_invite_email() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if public.is_admin() then delete from public.login_emails where phone = old.phone; end if;
  return null;
end $$;
revoke execute on function public.drop_invite_email() from anon, authenticated, public;
create trigger account_invites_drop_email after delete on public.account_invites
  for each row execute function public.drop_invite_email();

-- Queues a mail for a number that has an email, and asks the account-mail function to send it.
create function public.queue_account_mail(p_kind text, p_phone text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_url text := public.setting_text('edge_functions_url');
begin
  delete from public.account_mails where created_at < now() - interval '1 day';
  if not exists (select 1 from public.login_emails where phone = p_phone) then return; end if;
  -- At most 5 codes an hour to one number and 60 in all.
  if p_kind = 'code' then
    perform pg_advisory_xact_lock(hashtext('account_mail'));
    if (select count(*) from public.account_mails where kind = 'code' and phone = p_phone and created_at > now() - interval '1 hour') >= 5
       or (select count(*) from public.account_mails where kind = 'code' and created_at > now() - interval '1 hour') >= 60 then
      return;
    end if;
  end if;
  insert into public.account_mails (kind, phone) values (p_kind, p_phone) returning id into v_id;
  if v_url is not null and exists (select 1 from pg_catalog.pg_extension where extname = 'pg_net') then
    execute 'select net.http_post(url := $1, body := $2, headers := $3, timeout_milliseconds := 30000)'
      using v_url || '/account-mail', jsonb_build_object('id', v_id), '{"Content-Type": "application/json"}'::jsonb;
  end if;
end $$;
revoke execute on function public.queue_account_mail(text, text) from anon, authenticated, public;

-- What the sending function reads: once per queued mail, and only while it is fresh. Never an admin's.
create function public.claim_account_mail(p_id uuid)
returns table (kind text, email text, phone text, name text, role public.user_role, code text)
language plpgsql security definer set search_path = '' as $$
declare v_kind text; v_phone text;
begin
  update public.account_mails m set claimed_at = now()
   where m.id = p_id and m.claimed_at is null and m.created_at > now() - interval '10 minutes'
  returning m.kind, m.phone into v_kind, v_phone;
  if not found then return; end if;
  return query
    select v_kind, e.email, v_phone,
           coalesce(nullif(s.name, ''), nullif(p.full_name, ''), i.name, ''),
           coalesce(i.role, p.role),
           (select c.code from public.login_codes c where c.phone = v_phone and c.created_at > now() - interval '10 minutes')
      from public.login_emails e
      left join public.profiles p on ltrim(p.phone, '+') = e.phone
      left join public.shops s on s.owner_id = p.id
      left join public.account_invites i on i.phone = e.phone
     where e.phone = v_phone and p.role is distinct from 'admin';
end $$;
revoke execute on function public.claim_account_mail(uuid) from anon, authenticated, public;
grant execute on function public.claim_account_mail(uuid) to service_role;

-- ------------------------------------------------------ the admin's side
create function public.admin_login_email(p_phone text) returns text
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admin_only' using errcode = '42501'; end if;
  return (select email from public.login_emails where phone = public.phone_digits(p_phone));
end $$;

-- Sets, changes or (with an empty email) removes the email of a shop or courier. p_welcome mails them
-- that the account was added.
create function public.admin_set_login_email(p_phone text, p_email text, p_welcome boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_phone text := public.phone_digits(p_phone);
  v_email text := lower(trim(coalesce(p_email, '')));
  v_user uuid;
  v_changed boolean;
begin
  if not public.is_admin() then raise exception 'admin_only' using errcode = '42501'; end if;
  select id into v_user from public.profiles where ltrim(phone, '+') = v_phone;
  if exists (select 1 from public.profiles where id = v_user and role = 'admin') then
    raise exception 'cannot_change_admin' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.account_invites where phone = v_phone)
     and not exists (select 1 from public.shops where owner_id = v_user)
     and not exists (select 1 from public.couriers where id = v_user) then
    raise exception 'user_not_found' using errcode = 'P0002';
  end if;

  if v_email = '' then
    delete from public.login_emails where phone = v_phone;
    v_changed := found;
  else
    if length(v_email) > 254 or v_email !~ '^[^[:space:]@<>,;]+@[^[:space:]@<>,;]+\.[^[:space:]@<>,;]+$' then
      raise exception 'invalid_email' using errcode = 'P0001';
    end if;
    insert into public.login_emails as e (phone, email) values (v_phone, v_email)
    on conflict (phone) do update set email = excluded.email, updated_at = now() where e.email <> excluded.email;
    v_changed := found;
  end if;
  -- Who changed it and for whom, without the address.
  if v_changed then
    insert into public.admin_actions (actor_id, action, target_id)
    values (auth.uid(), 'login_emails.' || case when v_email = '' then 'delete' else 'update' end, v_user::text);
  end if;
  if p_welcome and v_email <> '' then perform public.queue_account_mail('welcome', v_phone); end if;
end $$;

revoke execute on function public.admin_login_email(text), public.admin_set_login_email(text, text, boolean) from anon, public;
grant execute on function public.admin_login_email(text), public.admin_set_login_email(text, text, boolean) to authenticated;

-- ------------------------------------------------------ the code
-- As before (20261226002000_login_codes.sql), plus: the code also goes to the number's email.
create or replace function public.send_login_code(event jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_phone text := ltrim(coalesce(nullif(event #>> '{sms,phone}', ''), event #>> '{user,phone}', ''), '+');
  v_code text := coalesce(event #>> '{sms,otp}', '');
begin
  -- Someone changing their number: the code belongs to the new one. Without knowing which number it is for,
  -- it must not be shown next to the old one.
  if event #>> '{sms,phone}' is null and coalesce(event #>> '{user,new_phone}', '') <> '' then v_phone := ''; end if;
  if v_phone !~ '^201[0125][0-9]{8}$' or v_code = '' then
    return jsonb_build_object('error', jsonb_build_object('http_code', 400, 'message', 'not an Egyptian mobile number'));
  end if;
  delete from public.login_codes where created_at < now() - interval '10 minutes';
  insert into public.login_codes (phone, code) values (v_phone, v_code)
  on conflict (phone) do update set code = excluded.code, created_at = now();
  -- Signing in only, not a change of number. A mail that cannot be queued never stops a sign-in.
  if coalesce(event #>> '{user,new_phone}', '') = '' then
    begin
      perform public.queue_account_mail('code', v_phone);
    exception when others then
      raise warning 'account mail not queued: %', sqlstate;
    end;
  end if;
  return '{}'::jsonb;
end $$;
