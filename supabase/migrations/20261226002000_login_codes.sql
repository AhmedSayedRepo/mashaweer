-- Signing in with a real number before there is an SMS provider: Supabase Auth hands the code to
-- send_login_code instead of sending it, an admin sees it for ten minutes, and sends it from their own
-- WhatsApp to the number that asked. Turned on in the dashboard: Authentication -> Hooks -> Send SMS.
-- Turn it off once a provider is set up. Test numbers never get here: Auth knows their codes.

-- No policy and no privileges: only the two functions below touch it.
create table public.login_codes (
  phone text primary key,
  code text not null,
  created_at timestamptz not null default now()
);
revoke all on public.login_codes from anon, authenticated;
alter table public.login_codes enable row level security;

-- What Auth sends: {"user": {"phone": ...}, "sms": {"otp": ...}}.
create function public.send_login_code(event jsonb) returns jsonb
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
  return '{}'::jsonb;
end $$;

-- Codes still waiting: a used one is gone from the list. An admin's own account is never opened this way.
create function public.admin_login_codes() returns table (phone text, code text, name text, role public.user_role, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admin_only' using errcode = '42501'; end if;
  return query
    select l.phone, l.code,
           coalesce(nullif(s.name, ''), nullif(p.full_name, ''), i.name, r.name, ''),
           coalesce(i.role, p.role), l.created_at
      from public.login_codes l
      left join auth.users u on ltrim(u.phone, '+') = l.phone
      left join public.profiles p on p.id = u.id
      left join public.shops s on s.owner_id = u.id
      left join public.account_invites i on i.phone = l.phone
      left join public.signup_requests r on r.phone = l.phone
     where l.created_at > now() - interval '10 minutes'
       and (u.last_sign_in_at is null or u.last_sign_in_at < l.created_at)
       and p.role is distinct from 'admin'
     order by l.created_at;
end $$;

revoke execute on function public.send_login_code(jsonb), public.admin_login_codes() from anon, authenticated, public;
grant execute on function public.admin_login_codes() to authenticated;
do $$
begin
  if to_regrole('supabase_auth_admin') is not null then
    grant usage on schema public to supabase_auth_admin;
    grant execute on function public.send_login_code(jsonb) to supabase_auth_admin;
  end if;
end $$;
