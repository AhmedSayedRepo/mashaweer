-- The shop and courier apps ask this before they ask for a code: is this number registered for this app? One that
-- isn't gets no code, and is told only that, never what else the number may be. Anyone can ask, so the asks are
-- counted: past the limit the answer is null and the app goes on as before (the screen after the code still turns
-- away the wrong account).
create table public.phone_checks (
  ip text not null,
  at timestamptz not null default now()
);
create index phone_checks_at on public.phone_checks (at);
revoke all on public.phone_checks from anon, authenticated;
alter table public.phone_checks enable row level security;

create function public.phone_registered_for(p_app text, p_phone text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_phone text := public.phone_digits(p_phone);
  v_sender text := public.request_sender();
  v_courier boolean;
begin
  if coalesce(p_app, '') not in ('shop', 'courier') or v_phone !~ '^201[0125][0-9]{8}$' then return null; end if;
  delete from public.phone_checks c where c.at < now() - interval '1 hour';
  -- Many phones share one address on Egyptian mobile networks, so the limit for one is not tight.
  if (select count(*) from public.phone_checks c where c.ip = v_sender and v_sender <> '') >= 30
     or (select count(*) from public.phone_checks) >= 600 then
    return null;
  end if;
  insert into public.phone_checks (ip) values (v_sender);

  v_courier := exists (select 1 from public.couriers c join public.profiles p on p.id = c.id where ltrim(p.phone, '+') = v_phone);
  if p_app = 'courier' then
    return v_courier or exists (select 1 from public.account_invites i where i.phone = v_phone and i.role = 'courier');
  end if;
  -- A shop's owner, or someone a shop added as its employee, or whom the admin added as a shop.
  return exists (select 1 from public.shops s join public.profiles p on p.id = s.owner_id where ltrim(p.phone, '+') = v_phone)
      or (not v_courier
          and (exists (select 1 from public.shop_staff t where t.phone = v_phone)
               or exists (select 1 from public.account_invites i where i.phone = v_phone and i.role = 'shop')));
end $$;
revoke execute on function public.phone_registered_for(text, text) from public;
grant execute on function public.phone_registered_for(text, text) to anon, authenticated;
