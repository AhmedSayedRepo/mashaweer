-- A customer's email (optional). When the courier picks up, the delivery code and the tracking link are
-- mailed there by the order-mail function, through the sender saved in the settings.

alter table public.shop_customers add column email text not null default ''
  check (email = '' or (length(email) <= 254 and email ~ '^[^[:space:]@<>,;]+@[^[:space:]@<>,;]+\.[^[:space:]@<>,;]+$'));

-- As before (20261225001800_admin_manage.sql), plus the email. Null leaves it as it is: an app that
-- doesn't know about it yet must not wipe it.
drop function public.save_shop_customer(uuid, text, text, text);
create function public.save_shop_customer(p_customer uuid, p_phone text, p_name text, p_address text, p_email text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_shop uuid := public.my_shop_id();
  v_name text := left(trim(coalesce(p_name, '')), 200);
  v_address text := left(trim(coalesce(p_address, '')), 500);
  v_email text := lower(trim(p_email));
begin
  if v_shop is null then raise exception 'not_a_shop_account' using errcode = '42501'; end if;
  if coalesce(p_phone, '') !~ '^\+[0-9]{10,15}$' then raise exception 'invalid_customer' using errcode = 'P0001'; end if;
  begin
    if p_customer is null then
      insert into public.shop_customers (shop_id, phone, name, address, email) values (v_shop, p_phone, v_name, v_address, coalesce(v_email, ''));
    else
      update public.shop_customers
         set phone = p_phone, name = v_name, address = v_address, email = coalesce(v_email, email),
             lat = case when address = v_address then lat end, lng = case when address = v_address then lng end, updated_at = now()
       where id = p_customer and shop_id = v_shop;
      if not found then raise exception 'customer_not_found' using errcode = 'P0002'; end if;
    end if;
  exception
    when unique_violation then raise exception 'customer_exists' using errcode = 'P0001';
    when check_violation then raise exception 'invalid_email' using errcode = 'P0001';
  end;
end $$;
revoke execute on function public.save_shop_customer(uuid, text, text, text, text) from anon, public;
grant execute on function public.save_shop_customer(uuid, text, text, text, text) to authenticated;

-- From the new-order form, after the order has put the customer in the book: the email only.
create function public.set_shop_customer_email(p_phone text, p_email text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_shop uuid := public.my_shop_id();
begin
  if v_shop is null then raise exception 'not_a_shop_account' using errcode = '42501'; end if;
  begin
    update public.shop_customers set email = lower(trim(coalesce(p_email, ''))), updated_at = now()
     where shop_id = v_shop and phone = p_phone;
    if not found then raise exception 'customer_not_found' using errcode = 'P0002'; end if;
  exception when check_violation then
    raise exception 'invalid_email' using errcode = 'P0001';
  end;
end $$;
revoke execute on function public.set_shop_customer_email(text, text) from anon, public;
grant execute on function public.set_shop_customer_email(text, text) to authenticated;

-- One mail per order. Nothing about the customer is kept here: the function reads it when it sends.
create table public.order_mails (
  order_id uuid primary key references public.orders (id) on delete cascade,
  id uuid not null unique default gen_random_uuid(),
  created_at timestamptz not null default now(),
  claimed_at timestamptz
);
revoke all on public.order_mails from anon, authenticated;
alter table public.order_mails enable row level security;

create function public.queue_pickup_mail() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_url text;
begin
  -- A mail that cannot be queued never stops a pickup.
  begin
    if not exists (select 1 from public.order_contacts c
                     join public.shop_customers k on k.shop_id = new.shop_id and k.phone = c.customer_phone
                    where c.order_id = new.id and k.email <> '') then
      return new;
    end if;
    insert into public.order_mails (order_id) values (new.id) on conflict (order_id) do nothing returning id into v_id;
    v_url := public.setting_text('edge_functions_url');
    if v_id is not null and v_url is not null and exists (select 1 from pg_catalog.pg_extension where extname = 'pg_net') then
      execute 'select net.http_post(url := $1, body := $2, headers := $3, timeout_milliseconds := 30000)'
        using v_url || '/order-mail', jsonb_build_object('id', v_id), '{"Content-Type": "application/json"}'::jsonb;
    end if;
  exception when others then
    raise warning 'pickup mail not queued: %', sqlstate;
  end;
  return new;
end $$;
revoke execute on function public.queue_pickup_mail() from anon, authenticated, public;

create trigger orders_pickup_mail
  after update of status on public.orders
  for each row when (new.status = 'picked_up' and old.status is distinct from 'picked_up')
  execute function public.queue_pickup_mail();

-- What the sending function reads: once per order, only while it is fresh and the order is still on its way.
create function public.claim_order_mail(p_id uuid)
returns table (email text, customer_name text, shop_name text, courier_name text, code text, track_token text)
language plpgsql security definer set search_path = '' as $$
declare v_order uuid;
begin
  update public.order_mails m set claimed_at = now()
   where m.id = p_id and m.claimed_at is null and m.created_at > now() - interval '10 minutes'
  returning m.order_id into v_order;
  if not found then return; end if;
  return query
    select k.email, coalesce(nullif(trim(c.customer_name), ''), nullif(k.name, ''), ''), s.name,
           coalesce(split_part(nullif(trim(p.full_name), ''), ' ', 1), ''),
           public.shown_delivery_code(o.id, o.status), o.track_token
      from public.orders o
      join public.shops s on s.id = o.shop_id
      join public.order_contacts c on c.order_id = o.id
      join public.shop_customers k on k.shop_id = o.shop_id and k.phone = c.customer_phone
      left join public.profiles p on p.id = o.courier_id
     where o.id = v_order and o.status = 'picked_up' and k.email <> '';
end $$;
revoke execute on function public.claim_order_mail(uuid) from anon, authenticated, public;
grant execute on function public.claim_order_mail(uuid) to service_role;
