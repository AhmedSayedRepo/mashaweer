-- The customer rates the courier from their tracking link, once the order was delivered. The shop's own
-- rating (courier_ratings) stays apart. The courier's average is shown to the shop, the admin and the customer.

create table public.customer_ratings (
  order_id uuid primary key references public.orders (id) on delete cascade,
  courier_id uuid not null references public.couriers (id),
  stars smallint not null check (stars between 1 and 5),
  created_at timestamptz not null default now()
);
create index customer_ratings_courier_idx on public.customer_ratings (courier_id, created_at desc);
revoke all on public.customer_ratings from anon, authenticated;
grant select on public.customer_ratings to authenticated;
alter table public.customer_ratings enable row level security;
-- Which customer gave what is for the admin only; everyone else gets the average.
create policy customer_ratings_admin on public.customer_ratings for select to authenticated
  using ((select public.is_admin()));

create function public.courier_customer_rating(p_courier uuid) returns table (average numeric, ratings integer)
language sql stable security definer set search_path = '' as $$
  select round(avg(stars), 1), count(*)::integer from public.customer_ratings where courier_id = p_courier
$$;

-- The link is the key, as in public_order_track, and stops a day after the delivery. Another tap changes the rating.
create function public.public_rate_courier(p_token text, p_stars integer) returns void
language plpgsql security definer set search_path = '' as $$
declare v_order public.orders;
begin
  select o.* into v_order from public.orders o
   where length(p_token) = 32 and o.track_token = p_token
     and coalesce(o.delivered_at, o.cancelled_at, now()) > now() - interval '1 day';
  if not found then raise exception 'order_not_found' using errcode = 'P0002'; end if;
  if v_order.status <> 'delivered' or v_order.courier_id is null then
    raise exception 'order_not_delivered' using errcode = 'P0001';
  end if;
  if (p_stars between 1 and 5) is not true then raise exception 'invalid_rating' using errcode = 'P0001'; end if;
  insert into public.customer_ratings (order_id, courier_id, stars) values (v_order.id, v_order.courier_id, p_stars)
  on conflict (order_id) do update set stars = excluded.stars;
end $$;

-- What the customer sees on their link: the courier's average, and the stars they gave. Nothing before a courier accepts.
create function public.public_order_rating(p_token text)
returns table (average numeric, ratings integer, my_stars smallint)
language sql stable security definer set search_path = '' as $$
  select r.average, r.ratings, m.stars
    from public.orders o
    cross join lateral public.courier_customer_rating(o.courier_id) r
    left join public.customer_ratings m on m.order_id = o.id
   where length(p_token) = 32 and o.track_token = p_token and o.courier_id is not null
     and coalesce(o.delivered_at, o.cancelled_at, now()) > now() - interval '1 day'
$$;

-- The average of the courier of each of the shop's latest orders (as many as shop_board gives).
create function public.shop_courier_ratings() returns table (order_id uuid, average numeric, ratings integer)
language sql stable security definer set search_path = '' as $$
  with o as materialized (
    select id, courier_id from public.orders where shop_id = public.my_shop_id() order by requested_at desc limit 200
  ), c as (
    select d.courier_id, r.average, r.ratings
      from (select distinct courier_id from o where courier_id is not null) d
      cross join lateral public.courier_customer_rating(d.courier_id) r
  )
  select o.id, c.average, c.ratings from o join c on c.courier_id = o.courier_id
$$;

create function public.admin_customer_ratings() returns table (courier_id uuid, average numeric, ratings integer)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admin_only' using errcode = '42501'; end if;
  return query select r.courier_id, round(avg(r.stars), 1), count(*)::integer from public.customer_ratings r group by r.courier_id;
end $$;

revoke execute on function public.courier_customer_rating(uuid), public.public_rate_courier(text, integer),
  public.public_order_rating(text), public.shop_courier_ratings(), public.admin_customer_ratings() from anon, authenticated, public;
grant execute on function public.public_rate_courier(text, integer), public.public_order_rating(text) to anon, authenticated;
grant execute on function public.shop_courier_ratings(), public.admin_customer_ratings() to authenticated;
