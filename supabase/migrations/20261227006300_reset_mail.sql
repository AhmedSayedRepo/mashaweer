-- The admin's «forgot password» mail goes out like the rest of Mashaweer's mail, through the sender saved in
-- the settings. Auth still makes the link, with its own limits and expiry, and hands the mail to
-- send_auth_mail instead of sending it. Turned on in the dashboard: Authentication -> Hooks -> Send Email
-- -> Postgres -> send_auth_mail. Until then nothing changes. Once on, it is the only mail Auth sends:
-- the apps use no other (no sign-up, invite or magic link by email).

-- No policy and no privileges: only the two functions below touch it. The token is wiped when read.
create table public.reset_mails (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  email text not null,
  token_hash text not null,
  redirect_to text not null,
  created_at timestamptz not null default now(),
  claimed_at timestamptz
);
create index reset_mails_created_idx on public.reset_mails (created_at);
revoke all on public.reset_mails from anon, authenticated;
alter table public.reset_mails enable row level security;

-- What Auth sends: {"user": {"id", "email"}, "email_data": {"email_action_type", "token_hash", "redirect_to"}}.
-- It answers the same whatever happens: an error here would only be seen for an email that has an account.
create function public.send_auth_mail(event jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid;
  v_id uuid;
  v_email text := coalesce(event #>> '{user,email}', '');
  v_token text := coalesce(event #>> '{email_data,token_hash}', '');
  v_url text;
begin
  begin
    if event #>> '{email_data,email_action_type}' is distinct from 'recovery' or v_email = '' or v_token = '' then
      return '{}'::jsonb;
    end if;
    v_user := (event #>> '{user,id}')::uuid;
    -- Only admins sign in with an email and a password.
    if not exists (select 1 from public.profiles where id = v_user and role = 'admin') then return '{}'::jsonb; end if;
    delete from public.reset_mails where created_at < now() - interval '1 hour';
    perform pg_advisory_xact_lock(hashtext('reset_mail'));
    -- Past three in an hour, one every ten minutes, as for the sign-in codes; 30 an hour in all.
    if ((select count(*) from public.reset_mails where user_id = v_user) >= 3
        and exists (select 1 from public.reset_mails where user_id = v_user and created_at > now() - interval '10 minutes'))
       or (select count(*) from public.reset_mails) >= 30 then
      return '{}'::jsonb;
    end if;
    insert into public.reset_mails (user_id, email, token_hash, redirect_to)
    values (v_user, v_email, v_token, coalesce(event #>> '{email_data,redirect_to}', ''))
    returning id into v_id;
    v_url := public.setting_text('edge_functions_url');
    if v_url is not null and exists (select 1 from pg_catalog.pg_extension where extname = 'pg_net') then
      execute 'select net.http_post(url := $1, body := $2, headers := $3, timeout_milliseconds := 30000)'
        using v_url || '/reset-mail', jsonb_build_object('id', v_id), '{"Content-Type": "application/json"}'::jsonb;
    end if;
  exception when others then
    raise warning 'reset mail not queued: %', sqlstate;
  end;
  return '{}'::jsonb;
end $$;

-- What the sending function reads, once. Only the service key may call it.
create function public.claim_reset_mail(p_id uuid)
returns table (email text, name text, token_hash text, redirect_to text)
language sql security definer set search_path = '' as $$
  with queued as (
    select r.id, r.user_id, r.email, r.token_hash, r.redirect_to
      from public.reset_mails r
     where r.id = p_id and r.claimed_at is null and r.created_at > now() - interval '10 minutes'
       for update
  ), done as (
    update public.reset_mails r set claimed_at = now(), token_hash = '' from queued q where r.id = q.id
  )
  select q.email, public.mail_name(coalesce(p.full_name, '')), q.token_hash, q.redirect_to
    from queued q join public.profiles p on p.id = q.user_id and p.role = 'admin'
$$;

revoke execute on function public.send_auth_mail(jsonb), public.claim_reset_mail(uuid) from anon, authenticated, public;
grant execute on function public.claim_reset_mail(uuid) to service_role;
do $$
begin
  if to_regrole('supabase_auth_admin') is not null then
    grant usage on schema public to supabase_auth_admin;
    grant execute on function public.send_auth_mail(jsonb) to supabase_auth_admin;
  end if;
end $$;
