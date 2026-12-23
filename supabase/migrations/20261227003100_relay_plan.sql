-- Two subscriptions: Mashaweer alone, and Mashaweer with Relay. The link with Relay works only on the
-- days that a subscription with Relay covers. The amount is the admin's to type, as before.

-- What was recorded before is Mashaweer alone.
alter table public.subscriptions add column with_relay boolean not null default false;

create function public.shop_has_relay_plan(p_shop uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.subscriptions
     where shop_id = p_shop and with_relay and public.cairo_today() between starts_on and ends_on)
$$;

create function public.my_relay_plan() returns boolean
language sql stable security definer set search_path = '' as $$
  select public.shop_has_relay_plan(public.my_owned_shop())
$$;

-- As before, plus which of the two. An app that does not say records Mashaweer alone.
drop function public.record_subscription_payment(uuid, numeric, date, date, public.payment_method);
create function public.record_subscription_payment(
  p_shop uuid, p_amount numeric, p_starts_on date, p_ends_on date, p_method public.payment_method, p_with_relay boolean default false
) returns public.subscriptions
language plpgsql security definer set search_path = '' as $$
declare v public.subscriptions;
begin
  if not public.is_admin() then raise exception 'admin_only' using errcode = '42501'; end if;
  insert into public.subscriptions (shop_id, amount_egp, starts_on, ends_on, method, recorded_by, with_relay)
  values (p_shop, p_amount, p_starts_on, p_ends_on, p_method, auth.uid(), p_with_relay)
  returning * into v;
  return v;
end $$;

-- As before, plus: only with the subscription that has it.
create or replace function public.make_relay_key() returns text
language plpgsql security definer set search_path = '' as $$
declare v_shop uuid := public.my_owned_shop(); v_key text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if not public.shop_has_relay_plan(v_shop) then raise exception 'relay_not_in_plan' using errcode = 'P0001'; end if;
  insert into public.shop_relays (shop_id, key_hash) values (v_shop, encode(sha256(convert_to(v_key, 'UTF8')), 'hex'))
  on conflict (shop_id) do update set key_hash = excluded.key_hash, created_at = now(), seen_at = null;
  return v_key;
end $$;

-- As before, plus: the key is kept when the subscription ends, and works again when it is renewed.
create or replace function public.relay_shop(p_key text) returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare v_shop uuid;
begin
  select shop_id into v_shop from public.shop_relays where key_hash = encode(sha256(convert_to(p_key, 'UTF8')), 'hex');
  if v_shop is null then raise exception 'not_a_relay' using errcode = '42501'; end if;
  if not public.shop_has_relay_plan(v_shop) then raise exception 'relay_not_in_plan' using errcode = 'P0001'; end if;
  return v_shop;
end $$;

revoke execute on function
  public.shop_has_relay_plan(uuid), public.my_relay_plan(),
  public.record_subscription_payment(uuid, numeric, date, date, public.payment_method, boolean)
from anon, authenticated, public;
grant execute on function
  public.my_relay_plan(), public.record_subscription_payment(uuid, numeric, date, date, public.payment_method, boolean)
to authenticated;
