-- Phase 4 security review fixes (see docs/security/phase-4-review.md).
-- No DROP statements: policies are changed in place with ALTER POLICY.

-- S1. ID / licence photos: images only, at most 5 MB each.
update storage.buckets
   set file_size_limit = 5242880,
       allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/heic']
 where id = 'courier-docs';

-- S2. Only courier accounts can put files in the bucket (before, any signed-in user, a shop
-- owner too, could fill a folder of their own).
alter policy courier_docs_insert on storage.objects
  with check (
    bucket_id = 'courier-docs'
    and (storage.foldername(name))[1] = auth.uid()::text
    and exists (select 1 from public.couriers c where c.id = auth.uid())
  );
alter policy courier_docs_update on storage.objects
  using (bucket_id = 'courier-docs' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (
    bucket_id = 'courier-docs'
    and (storage.foldername(name))[1] = auth.uid()::text
    and exists (select 1 from public.couriers c where c.id = auth.uid())
  );

-- S3. Positions must be real coordinates (a bad value used to surface as a raw PostGIS error).
create or replace function public.update_my_location(p_lng double precision, p_lat double precision)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_point extensions.geography;
  v_interval interval := make_interval(secs => public.setting_int('ping_store_interval_s'));
begin
  if not exists (select 1 from public.couriers where id = auth.uid() and status = 'approved') then
    raise exception 'not_a_courier_account' using errcode = '42501';
  end if;
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180
     or p_lat = 'NaN'::double precision or p_lng = 'NaN'::double precision then
    raise exception 'invalid_location' using errcode = '22023';
  end if;
  v_point := extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography;

  insert into public.courier_locations (courier_id, location, updated_at)
  values (auth.uid(), v_point, now())
  on conflict (courier_id) do update set location = excluded.location, updated_at = excluded.updated_at;

  insert into public.location_pings (order_id, courier_id, location)
  select o.id, auth.uid(), v_point
    from public.orders o
   where o.courier_id = auth.uid() and o.status in ('accepted', 'picked_up')
     and not exists (select 1 from public.location_pings p
                      where p.order_id = o.id and p.recorded_at > now() - v_interval);
end $$;

revoke execute on function public.update_my_location(double precision, double precision) from anon, public;
grant execute on function public.update_my_location(double precision, double precision) to authenticated;
