-- Linking Relay with no code to copy: the app opens Relay, or shows a QR for another device, with a
-- ticket that works once and for ten minutes. Relay shows whose it is, and on the person's yes trades it
-- for the key, which nobody ever sees.

create table public.relay_pairings (
  -- Only the ticket's SHA-256 is kept.
  token_hash text primary key check (token_hash ~ '^[0-9a-f]{64}$'),
  -- No shop: the admin's Relay.
  shop_id uuid references public.shops (id) on delete cascade,
  expires_at timestamptz not null default now() + interval '10 minutes'
);
revoke all on public.relay_pairings from anon, authenticated;
alter table public.relay_pairings enable row level security;

-- A new ticket ends the one before.
create function public.new_relay_pairing(p_shop uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare v_token text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  delete from public.relay_pairings where shop_id is not distinct from p_shop or expires_at < now();
  insert into public.relay_pairings (token_hash, shop_id)
  values (encode(sha256(convert_to(v_token, 'UTF8')), 'hex'), p_shop);
  return v_token;
end $$;

create function public.make_relay_pairing() returns text
language plpgsql security definer set search_path = '' as $$
declare v_shop uuid := public.my_owned_shop();
begin
  if not public.shop_has_relay_plan(v_shop) then raise exception 'relay_not_in_plan' using errcode = 'P0001'; end if;
  return public.new_relay_pairing(v_shop);
end $$;

create function public.make_admin_relay_pairing() returns text
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_super_admin() then raise exception 'super_admin_only' using errcode = '42501'; end if;
  return public.new_relay_pairing(null);
end $$;

-- What Relay shows before anyone agrees: whose ticket it is. Asking does not use it up.
create function public.relay_pairing_info(p_token text) returns table (admin boolean, shop_name text)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  return query
    select p.shop_id is null, s.name
      from public.relay_pairings p left join public.shops s on s.id = p.shop_id
     where p.token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex') and p.expires_at > now();
  if not found then raise exception 'pairing_expired' using errcode = 'P0001'; end if;
end $$;

-- Once: the ticket goes, and a new key takes the place of any before.
create function public.relay_claim_pairing(p_token text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_shop uuid;
  v_key text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  v_hash text := encode(sha256(convert_to(v_key, 'UTF8')), 'hex');
begin
  delete from public.relay_pairings
   where token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex') and expires_at > now()
  returning shop_id into v_shop;
  if not found then raise exception 'pairing_expired' using errcode = 'P0001'; end if;
  if v_shop is null then
    insert into public.admin_relay (key_hash) values (v_hash)
    on conflict (only_row) do update set key_hash = excluded.key_hash, created_at = now(), seen_at = null;
  else
    if not public.shop_has_relay_plan(v_shop) then raise exception 'relay_not_in_plan' using errcode = 'P0001'; end if;
    insert into public.shop_relays (shop_id, key_hash) values (v_shop, v_hash)
    on conflict (shop_id) do update set key_hash = excluded.key_hash, created_at = now(), seen_at = null;
  end if;
  return v_key;
end $$;

revoke execute on function
  public.new_relay_pairing(uuid), public.make_relay_pairing(), public.make_admin_relay_pairing(),
  public.relay_pairing_info(text), public.relay_claim_pairing(text)
from anon, authenticated, public;
grant execute on function public.make_relay_pairing(), public.make_admin_relay_pairing() to authenticated;
-- Relay has no account: the ticket is what lets it in.
grant execute on function public.relay_pairing_info(text), public.relay_claim_pairing(text) to anon;
