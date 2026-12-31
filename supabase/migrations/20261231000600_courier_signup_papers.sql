-- A courier who asks to join from the website sends the motorcycle's number and a photo of their national
-- ID, and may send their licence. The photos go to the private 'courier-docs' bucket, under signup/, where
-- only admins can read them; when the courier is added they go on their record.

alter table public.signup_requests
  add column plate_number text not null default '' check (length(plate_number) <= 20),
  add column national_id_path text,
  add column license_path text;
alter table public.account_invites add column national_id_path text, add column license_path text;
-- When they agreed to the courier's terms, and the deduction for a late restaurant order that they agreed
-- to: its share, and after how many minutes from pickup.
alter table public.signup_requests add column terms_accepted_at timestamptz, add column terms_cut_pct integer, add column terms_late_min integer;
alter table public.account_invites add column terms_accepted_at timestamptz, add column terms_cut_pct integer, add column terms_late_min integer;
alter table public.couriers add column terms_accepted_at timestamptz, add column terms_cut_pct integer, add column terms_late_min integer;

create or replace function pg_temp.patch(p_function regprocedure, p_from text, p_to text) returns void
language plpgsql as $$
declare v_old text := pg_get_functiondef(p_function); v_new text := replace(v_old, p_from, p_to);
begin
  if v_new = v_old then raise exception 'nothing to change in %', p_function; end if;
  execute v_new;
end $$;

-- ------------------------------------------------------ the photos
-- Someone with no account may only add one, under a name of its own, and only so many: 100 in an hour and
-- 600 waiting in all. They can't read, replace or list anything.
create function public.may_add_signup_doc(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_name ~ '^signup/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/(national_id|license)\.jpg$'
     and (select count(*) from storage.objects o
           where o.bucket_id = 'courier-docs' and o.name like 'signup/%' and o.created_at > now() - interval '1 hour') < 100
     and (select count(*) from storage.objects o where o.bucket_id = 'courier-docs' and o.name like 'signup/%') < 600
$$;
revoke execute on function public.may_add_signup_doc(text) from public;
grant execute on function public.may_add_signup_doc(text) to anon;
create policy courier_docs_signup on storage.objects for insert to anon
  with check (bucket_id = 'courier-docs' and public.may_add_signup_doc(name));

-- ------------------------------------------------------ asking
-- A courier asks only with their papers; a shop as before.
select pg_temp.patch('public.request_signup(text, text, text, text, text)',
  'if coalesce(p_website, '''') <> '''' then return; end if;',
  'if p_role = ''courier'' and current_setting(''mashaweer.signup_papers'', true) is distinct from ''1'' then
    raise exception ''signup_papers_required'' using errcode = ''P0001'';
  end if;
  if coalesce(p_website, '''') <> '''' then return; end if;');

-- p_upload is the folder the page made for its photos. It answers the same whether or not the number is known.
create function public.request_courier_signup(
  p_name text, p_phone text, p_plate text, p_upload uuid, p_license boolean default false,
  p_area text default '', p_website text default '', p_terms_cut integer default null, p_terms_min integer default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_plate text := left(regexp_replace(trim(coalesce(p_plate, '')), '\s+', ' ', 'g'), 20);
  v_id text := 'signup/' || p_upload::text || '/national_id.jpg';
  v_license text := case when coalesce(p_license, false) then 'signup/' || p_upload::text || '/license.jpg' end;
begin
  if v_plate = '' then raise exception 'invalid_signup' using errcode = 'P0001'; end if;
  -- What they were shown, or they are shown the terms again.
  if p_terms_cut is distinct from public.setting_int('late_restaurant_cut_pct')
     or p_terms_min is distinct from public.setting_int('late_restaurant_min') then
    raise exception 'terms_not_accepted' using errcode = 'P0001';
  end if;
  if not exists (select 1 from storage.objects o where o.bucket_id = 'courier-docs' and o.name = v_id
                   and o.created_at > now() - interval '1 hour')
     or (v_license is not null and not exists (select 1 from storage.objects o where o.bucket_id = 'courier-docs' and o.name = v_license)) then
    raise exception 'signup_papers_required' using errcode = 'P0001';
  end if;
  perform set_config('mashaweer.signup_papers', '1', true);
  perform public.request_signup('courier', p_name, p_phone, p_area, p_website);
  perform set_config('mashaweer.signup_papers', '', true);
  -- Only a request that has no papers takes these: nobody replaces what another person sent.
  update public.signup_requests r set plate_number = v_plate, national_id_path = v_id, license_path = v_license,
         terms_accepted_at = now(), terms_cut_pct = p_terms_cut, terms_late_min = p_terms_min
   where r.phone = ltrim(trim(coalesce(p_phone, '')), '+') and r.role = 'courier' and r.national_id_path is null
     and coalesce(p_website, '') = ''
     and not exists (select 1 from public.signup_requests x where x.national_id_path = v_id);
end $$;
revoke execute on function public.request_courier_signup(text, text, text, uuid, boolean, text, text, integer, integer) from public, anon, authenticated;
grant execute on function public.request_courier_signup(text, text, text, uuid, boolean, text, text, integer, integer) to anon, authenticated;

-- ------------------------------------------------------ on to the courier
-- Whichever way they are added. Before the request is closed (20261225001900_landing.sql runs after).
create function public.carry_signup_papers() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_phone text; v record;
begin
  if tg_table_name = 'account_invites' then
    if new.role <> 'courier' then return new; end if;
    v_phone := new.phone;
  else
    select ltrim(phone, '+') into v_phone from public.profiles where id = new.id;
  end if;
  select plate_number, national_id_path, license_path, terms_accepted_at, terms_cut_pct, terms_late_min into v from public.account_invites
   where phone = v_phone and role = 'courier' and national_id_path is not null;
  if not found then
    select plate_number, national_id_path, license_path, terms_accepted_at, terms_cut_pct, terms_late_min into v from public.signup_requests
     where phone = v_phone and role = 'courier';
    if not found then return new; end if;
  end if;
  new.national_id_path := coalesce(new.national_id_path, v.national_id_path);
  new.license_path := coalesce(new.license_path, v.license_path);
  new.terms_accepted_at := coalesce(new.terms_accepted_at, v.terms_accepted_at);
  new.terms_cut_pct := coalesce(new.terms_cut_pct, v.terms_cut_pct);
  new.terms_late_min := coalesce(new.terms_late_min, v.terms_late_min);
  if coalesce(new.plate_number, '') = '' then new.plate_number := v.plate_number; end if;
  return new;
end $$;
revoke execute on function public.carry_signup_papers() from anon, authenticated, public;
create trigger account_invites_carry_papers before insert on public.account_invites
  for each row execute function public.carry_signup_papers();
create trigger couriers_carry_papers before insert on public.couriers
  for each row execute function public.carry_signup_papers();

-- ------------------------------------------------------ the ones nobody kept
-- Uploaded and never asked with, or their request or invitation is gone. The clean-photos function removes them.
create function public.expired_signup_papers(p_limit integer default 100) returns setof text
language sql stable security definer set search_path = '' as $$
  select o.name from storage.objects o
   where o.bucket_id = 'courier-docs' and o.name like 'signup/%' and o.created_at < now() - interval '1 day'
     and not exists (select 1 from public.signup_requests r where o.name in (r.national_id_path, r.license_path))
     and not exists (select 1 from public.account_invites i where o.name in (i.national_id_path, i.license_path))
     and not exists (select 1 from public.couriers c where o.name in (c.national_id_path, c.license_path))
   order by o.created_at
   limit least(greatest(p_limit, 0), 1000)
$$;
revoke execute on function public.expired_signup_papers(integer) from anon, authenticated, public;
grant execute on function public.expired_signup_papers(integer) to service_role;
-- The daily run also goes when receipt photos are kept for ever.
select pg_temp.patch('public.start_photo_cleanup()', 'public.setting_int(''receipt_keep_days'') <= 0 or ', '');
