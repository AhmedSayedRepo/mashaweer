-- Room for more couriers and shops on the same server: old photos can be removed by themselves, the
-- courier's list no longer reads every order ever made, and a transfer's photo and answer arrive live, so
-- the apps need not keep asking for them.

-- ------------------------------------------------------ the courier's list
-- courier_board asks for the waiting orders of a zone (orders_open_idx) or the ones this courier
-- carries. Without an index for the second, both halves were read from the whole table.
create index orders_carried_idx on public.orders (courier_id) where status in ('accepted', 'picked_up');

-- ------------------------------------------------------ transfers, live
-- Who may read a row is unchanged (order_transfers_of_the_order): the shop, the courier and the admin.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.order_transfers;
  end if;
end $$;

-- ------------------------------------------------------ old photos
-- Photos of receipts and transfers fill the file space. They are kept for a month, the owner's choice:
-- app_settings 'receipt_keep_days'. 0 keeps them for ever; under 7 counts as 7. Only the photos go: the
-- orders, the money and the transfers stay recorded.
insert into public.app_settings (key, value) values ('receipt_keep_days', '30') on conflict (key) do nothing;

-- The photos whose time is over. Never one of an order on its way, never a customer's transfer while its
-- money is still open, and never the screenshot of a fee that nobody decided about yet.
create function public.expired_photos(p_limit integer default 100) returns setof text
language sql stable security definer set search_path = '' as $$
  with keep as (select public.setting_int('receipt_keep_days') as days),
  old as (
    select o.name, o.created_at,
           case when o.name ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/(receipt|transfer)$' then left(o.name, 36)::uuid end as order_id
      from storage.objects o, keep
     where keep.days > 0 and o.bucket_id = 'order-receipts'
       and o.created_at < now() - make_interval(days => greatest(keep.days, 7))
  )
  select p.name from old p
   where (p.order_id is not null
          and not exists (select 1 from public.orders r where r.id = p.order_id and r.status not in ('delivered', 'cancelled'))
          and not (p.name like '%/transfer'
                   and exists (select 1 from public.order_cash m where m.order_id = p.order_id and m.received_at is null)))
      or (p.name like 'fee/%'
          and not exists (select 1 from public.fee_transfers f
                           where f.id::text = split_part(p.name, '/', 3) and f.state not in ('confirmed', 'refused')))
   order by p.created_at
   limit least(greatest(p_limit, 0), 1000)
$$;

-- After the files are gone: an order whose receipt was removed no longer offers to show it.
create function public.forget_photos(p_names text[]) returns void
language sql security definer set search_path = '' as $$
  update public.orders r set receipt_at = null
   where r.receipt_at is not null
     and r.id in (select left(n, 36)::uuid from unnest(p_names) n
                   where n ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/receipt$')
     and not exists (select 1 from storage.objects o where o.bucket_id = 'order-receipts' and o.name = r.id::text || '/receipt')
$$;

-- The files themselves are removed by the clean-photos Edge Function: the database may not delete them.
create function public.start_photo_cleanup() returns void
language plpgsql security definer set search_path = '' as $$
declare v_url text := public.setting_text('edge_functions_url');
begin
  if public.setting_int('receipt_keep_days') <= 0 or v_url is null
     or not exists (select 1 from pg_catalog.pg_extension where extname = 'pg_net') then return; end if;
  execute 'select net.http_post(url := $1, body := $2, headers := $3, timeout_milliseconds := 30000)'
    using v_url || '/clean-photos', '{}'::jsonb, '{"Content-Type": "application/json"}'::jsonb;
end $$;

revoke execute on function public.expired_photos(integer), public.forget_photos(text[]), public.start_photo_cleanup()
  from anon, authenticated, public;
grant execute on function public.expired_photos(integer), public.forget_photos(text[]) to service_role;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    execute $c$ select cron.schedule('clean-photos', '41 1 * * *', 'select public.start_photo_cleanup()') $c$;
  end if;
end $$;
