-- The mail that sends a new admin their sign-in: a Gmail address and its App Password, saved by the
-- super admin from the settings, as in Relay and QA Studio. The password is kept in Supabase Vault;
-- no app ever reads it back, only the admin-users function (with the service key) when it sends.

create table public.mail_settings (
  -- One row for the whole project.
  only_row boolean primary key default true check (only_row),
  sender_name text not null check (length(sender_name) between 1 and 60),
  sender_email text not null check (length(sender_email) <= 254 and sender_email ~ '^[^[:space:]@<>,;]+@[^[:space:]@<>,;]+\.[^[:space:]@<>,;]+$'),
  password_secret uuid not null,
  updated_at timestamptz not null default now()
);
revoke all on public.mail_settings from anon, authenticated;
alter table public.mail_settings enable row level security;
create trigger mail_settings_admin_log after insert or update or delete on public.mail_settings
  for each row execute function public.log_admin_action('sender_email', 'updated_at');

create function public.admin_mail_settings()
returns table (sender_name text, sender_email text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_super_admin() then raise exception 'super_admin_only' using errcode = '42501'; end if;
  return query select m.sender_name, m.sender_email from public.mail_settings m;
end $$;

-- An empty password keeps the saved one. It belongs to its address, so a new address needs its own.
create function public.admin_save_mail_settings(p_sender_name text, p_sender_email text, p_password text default '')
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_name text := trim(coalesce(p_sender_name, ''));
  v_email text := lower(trim(coalesce(p_sender_email, '')));
  -- Google shows an App Password in four groups with spaces.
  v_password text := regexp_replace(coalesce(p_password, ''), '[[:space:]]', '', 'g');
  v_old public.mail_settings;
  v_secret uuid;
begin
  if not public.is_super_admin() then raise exception 'super_admin_only' using errcode = '42501'; end if;
  if length(v_name) not between 1 and 60 or v_name ~ '[<>"[:cntrl:]]' or length(v_email) > 254
     or v_email !~ '^[^[:space:]@<>,;]+@[^[:space:]@<>,;]+\.[^[:space:]@<>,;]+$' then
    raise exception 'invalid_mail_sender' using errcode = 'P0001';
  end if;
  if v_password <> '' and length(v_password) <> 16 then raise exception 'invalid_app_password' using errcode = 'P0001'; end if;

  select * into v_old from public.mail_settings for update;
  if v_password = '' and (v_old.sender_email is null or v_old.sender_email <> v_email) then
    raise exception 'mail_password_needed' using errcode = 'P0001';
  end if;

  v_secret := v_old.password_secret;
  if v_secret is null then
    v_secret := vault.create_secret(v_password, 'mail_app_password', 'Gmail App Password for the mail that sends admin sign-ins');
  elsif v_password <> '' then
    perform vault.update_secret(v_secret, v_password);
  end if;

  insert into public.mail_settings (sender_name, sender_email, password_secret)
  values (v_name, v_email, v_secret)
  on conflict (only_row) do update
    set sender_name = excluded.sender_name, sender_email = excluded.sender_email,
        password_secret = excluded.password_secret, updated_at = now();
end $$;

create function public.admin_clear_mail_settings() returns void
language plpgsql security definer set search_path = '' as $$
declare v_secret uuid;
begin
  if not public.is_super_admin() then raise exception 'super_admin_only' using errcode = '42501'; end if;
  delete from public.mail_settings where only_row returning password_secret into v_secret;
  if v_secret is not null then delete from vault.secrets where id = v_secret; end if;
end $$;

-- What the sending function reads. Only the service key may call it.
create function public.mail_sender()
returns table (sender_name text, sender_email text, password text)
language sql stable security definer set search_path = '' as $$
  select m.sender_name, m.sender_email, s.decrypted_secret
    from public.mail_settings m
    join vault.decrypted_secrets s on s.id = m.password_secret
$$;

revoke execute on function public.admin_mail_settings(), public.admin_save_mail_settings(text, text, text),
  public.admin_clear_mail_settings(), public.mail_sender()
from anon, authenticated, public;
grant execute on function public.admin_mail_settings(), public.admin_save_mail_settings(text, text, text),
  public.admin_clear_mail_settings()
to authenticated;
grant execute on function public.mail_sender() to service_role;
