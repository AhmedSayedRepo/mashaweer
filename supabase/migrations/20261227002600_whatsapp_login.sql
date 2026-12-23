-- Signing in by sending Mashaweer a WhatsApp message, instead of waiting for an admin to send the code.
-- The message proves the number: WhatsApp says who sent it. Nothing is sent back, so nothing is charged.
--
-- 1. The app asks for a code as always; Auth hands it to send_login_code (login_codes).
-- 2. start_whatsapp_login gives the app a ticket, which it keeps, and a word, which goes in the message.
-- 3. The whatsapp-webhook function reports the message. The word and the sender must both match.
-- 4. The app asks with its ticket, gets the code, and signs in with it.
-- Off until whatsapp_login_number holds the number. The admin's list of codes stays as it was.
insert into public.app_settings (key, value) values ('whatsapp_login_number', '""') on conflict (key) do nothing;

-- No policy and no privileges: only the functions below touch it.
create table public.whatsapp_logins (
  ticket uuid primary key default gen_random_uuid(),
  word text not null unique,
  phone text not null,
  confirmed_at timestamptz,
  created_at timestamptz not null default now()
);
create index whatsapp_logins_phone_idx on public.whatsapp_logins (phone);
revoke all on public.whatsapp_logins from anon, authenticated;
alter table public.whatsapp_logins enable row level security;

-- No row when it is off, or when this number is not waiting for a code (test numbers never are).
create function public.start_whatsapp_login(p_phone text) returns table (ticket uuid, word text, send_to text)
language plpgsql security definer set search_path = '' as $$
declare
  v_to text := public.setting_text('whatsapp_login_number');
  v_phone text := ltrim(coalesce(p_phone, ''), '+');
begin
  if coalesce(v_to, '') !~ '^[0-9]{8,15}$' then return; end if;
  delete from public.whatsapp_logins l where l.created_at < now() - interval '10 minutes';
  perform pg_advisory_xact_lock(hashtext('whatsapp_login:' || v_phone));
  if not exists (select 1 from public.login_codes c where c.phone = v_phone and c.created_at > now() - interval '10 minutes')
     or (select count(*) from public.whatsapp_logins l where l.phone = v_phone) >= 5 then
    return;
  end if;
  return query
    insert into public.whatsapp_logins as l (phone, word)
    values (v_phone, upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)))
    returning l.ticket, l.word, v_to;
end $$;

-- From the webhook only. The sender is the one WhatsApp names, never something written in the message.
create function public.confirm_whatsapp_login(p_phone text, p_text text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update public.whatsapp_logins l set confirmed_at = now()
   where l.phone = ltrim(coalesce(p_phone, ''), '+')
     and l.word = substring(upper(p_text) from '\m[0-9A-F]{10}\M')
     and l.confirmed_at is null and l.created_at > now() - interval '10 minutes';
  return found;
end $$;

-- Null until the message arrives. The ticket never leaves the phone that asked.
create function public.whatsapp_login_code(p_ticket uuid) returns text
language sql stable security definer set search_path = '' as $$
  select c.code
    from public.whatsapp_logins l
    join public.login_codes c on c.phone = l.phone and c.created_at > now() - interval '10 minutes'
   where l.ticket = p_ticket and l.confirmed_at is not null and l.created_at > now() - interval '10 minutes'
     and not exists (select 1 from public.profiles p where ltrim(p.phone, '+') = l.phone and p.role = 'admin')
$$;

revoke execute on function public.start_whatsapp_login(text), public.whatsapp_login_code(uuid), public.confirm_whatsapp_login(text, text)
from anon, authenticated, public;
grant execute on function public.start_whatsapp_login(text), public.whatsapp_login_code(uuid) to anon, authenticated;
grant execute on function public.confirm_whatsapp_login(text, text) to service_role;
