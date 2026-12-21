-- Phase 2: a tracking link for the end customer. Each order gets an unguessable token; the
-- public page (mashaweer-landing /t/<token>) reads only what the customer needs through
-- public_order_track. The shop sends the link from its own WhatsApp.

alter table public.orders
  add column track_token text not null unique default replace(gen_random_uuid()::text, '-', '');

-- The shop's share details for one of its orders.
create function public.shop_order_share(p_order uuid)
returns table (track_token text, status public.order_status, customer_name text, customer_phone text,
               shop_name text, courier_name text)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if not exists (select 1 from public.orders o join public.shops s on s.id = o.shop_id
                  where o.id = p_order and s.owner_id = auth.uid()) then
    raise exception 'order_not_found' using errcode = 'P0002';
  end if;
  return query
    select o.track_token, o.status, c.customer_name, c.customer_phone, s.name, nullif(cp.full_name, '')
      from public.orders o
      join public.shops s on s.id = o.shop_id
      left join public.order_contacts c on c.order_id = o.id
      left join public.profiles cp on cp.id = o.courier_id
     where o.id = p_order;
end $$;
revoke execute on function public.shop_order_share(uuid) from anon, public;
grant execute on function public.shop_order_share(uuid) to authenticated;

-- What the customer's tracking page shows. No phone numbers but the shop's; the courier's
-- position only while the order is on its way; nothing about the order a day after it ends.
create function public.public_order_track(p_token text)
returns table (
  status public.order_status, shop_name text, shop_phone text,
  shop_lat double precision, shop_lng double precision,
  dropoff_lat double precision, dropoff_lng double precision,
  courier_name text, courier_lat double precision, courier_lng double precision, courier_seen_at timestamptz,
  requested_at timestamptz, accepted_at timestamptz, picked_up_at timestamptz,
  delivered_at timestamptz, cancelled_at timestamptz
)
language sql stable security definer set search_path = '' as $$
  select o.status, s.name, coalesce(s.phone, sp.phone),
         extensions.st_y(s.location::extensions.geometry), extensions.st_x(s.location::extensions.geometry),
         extensions.st_y(o.dropoff_location::extensions.geometry), extensions.st_x(o.dropoff_location::extensions.geometry),
         split_part(nullif(trim(cp.full_name), ''), ' ', 1),
         case when o.status in ('accepted', 'picked_up') then extensions.st_y(l.location::extensions.geometry) end,
         case when o.status in ('accepted', 'picked_up') then extensions.st_x(l.location::extensions.geometry) end,
         case when o.status in ('accepted', 'picked_up') then l.updated_at end,
         o.requested_at, o.accepted_at, o.picked_up_at, o.delivered_at, o.cancelled_at
    from public.orders o
    join public.shops s on s.id = o.shop_id
    join public.profiles sp on sp.id = s.owner_id
    left join public.profiles cp on cp.id = o.courier_id
    left join public.courier_locations l on l.courier_id = o.courier_id
   where length(p_token) = 32 and o.track_token = p_token
     and coalesce(o.delivered_at, o.cancelled_at, now()) > now() - interval '1 day'
$$;
revoke execute on function public.public_order_track(text) from public;
grant execute on function public.public_order_track(text) to anon, authenticated;

-- -------------------------------------------------- automatic WhatsApp
-- When the courier picks up, a message to the customer is queued and the send-whatsapp Edge
-- Function is called to deliver it from Mashaweer's own WhatsApp number (Cloud API template
-- "order_on_the_way"). Until that number exists the function marks messages not_configured,
-- and the shop app offers a manual WhatsApp button instead.
create type public.message_status as enum ('pending', 'sent', 'failed', 'not_configured');

create table public.outbound_messages (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  channel text not null default 'whatsapp',
  template text not null,
  to_phone text not null,
  params jsonb not null default '{}',
  status public.message_status not null default 'pending',
  error text,
  provider_id text,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  unique (order_id, template)
);
revoke all on public.outbound_messages from anon, authenticated;
grant select on public.outbound_messages to authenticated;
alter table public.outbound_messages enable row level security;
create policy outbound_messages_admin_or_shop on public.outbound_messages for select to authenticated
  using (public.is_admin() or exists (select 1 from public.orders o join public.shops s on s.id = o.shop_id
                                       where o.id = order_id and s.owner_id = auth.uid()));

-- Where the Edge Functions live (set per project, e.g. https://<ref>.supabase.co/functions/v1).
-- Without it messages stay queued.
create function public.setting_text(p_key text) returns text
language sql stable security definer set search_path = '' as $$
  select value #>> '{}' from public.app_settings where key = p_key
$$;
revoke execute on function public.setting_text(text) from anon, authenticated, public;

create function public.queue_on_the_way_message() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_phone text;
  v_url text := public.setting_text('edge_functions_url');
begin
  select customer_phone into v_phone from public.order_contacts where order_id = new.id;
  if v_phone is null or v_phone !~ '^\+[0-9]{10,15}$' then return new; end if;
  insert into public.outbound_messages (order_id, template, to_phone, params)
  select new.id, 'order_on_the_way', v_phone, jsonb_build_object(
           'customer_name', coalesce(nullif(trim(c.customer_name), ''), 'يا فندم'),
           'shop_name', s.name,
           'courier_name', coalesce(split_part(nullif(trim(p.full_name), ''), ' ', 1), 'الطيار'),
           'track_token', new.track_token)
    from public.order_contacts c
    join public.shops s on s.id = new.shop_id
    left join public.profiles p on p.id = new.courier_id
   where c.order_id = new.id
  on conflict (order_id, template) do nothing
  returning id into v_id;
  if v_id is not null and v_url is not null
     and exists (select 1 from pg_catalog.pg_extension where extname = 'pg_net') then
    begin
      execute 'select net.http_post(url := $1, body := $2, headers := $3)'
        using v_url || '/send-whatsapp', jsonb_build_object('id', v_id), '{"Content-Type": "application/json"}'::jsonb;
    exception when others then
      raise warning 'send-whatsapp call failed: %', sqlerrm;
    end;
  end if;
  return new;
end $$;
revoke execute on function public.queue_on_the_way_message() from anon, authenticated, public;

create trigger orders_on_the_way_message
  after update of status on public.orders
  for each row when (new.status = 'picked_up' and old.status is distinct from 'picked_up')
  execute function public.queue_on_the_way_message();
