-- The courier's photo of the receipt is read too, and the customer on it (address, name, number) goes on the
-- order, everywhere it shows. The customer is then saved in the shop's book, as if the shop had written them.
-- What the shop had written is kept beside it. The same reader on our own server reads it.

alter table public.receipt_reads
  add column courier_id uuid references public.couriers (id) on delete cascade,
  add column order_id uuid references public.orders (id) on delete cascade,
  add column applied_at timestamptz;

-- What the shop wrote, kept when a receipt puts something else in its place.
alter table public.orders add column shop_address text;
grant select (shop_address) on public.orders to authenticated;
alter table public.order_contacts add column shop_name text, add column shop_phone text;

create or replace function pg_temp.patch(p_function regprocedure, p_from text, p_to text) returns void
language plpgsql as $$
declare v_old text := pg_get_functiondef(p_function); v_new text := replace(v_old, p_from, p_to);
begin
  if v_new = v_old then raise exception 'nothing to change in %', p_function; end if;
  execute v_new;
end $$;

-- Erasing a shop takes what it had written as well.
select pg_temp.patch('public.admin_erase_user(uuid)', 'set dropoff_address = ''ممسوح'',', 'set shop_address = null, dropoff_address = ''ممسوح'',');

-- A courier's photos don't count against the shop's own limit, and the shop doesn't read them.
select pg_temp.patch('public.read_receipt(text)', 'where r.shop_id = v_shop.id', 'where r.shop_id = v_shop.id and r.courier_id is null');

create or replace function public.receipt_read(p_id uuid) returns table (state text, words text, first_words text)
language sql stable security definer set search_path = '' as $$
  select r.state, r.words, r.first_words from public.receipt_reads r
   where r.id = p_id and case when r.courier_id is null then r.shop_id = public.my_shop_id() else r.courier_id = auth.uid() end
$$;

create function public.courier_read_receipt(p_order uuid, p_photo text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_order public.orders;
  v_photo bytea;
  v_id uuid;
begin
  -- Locked so that the counts below hold.
  select * into v_order from public.orders
   where id = p_order and courier_id = auth.uid() and status in ('accepted', 'picked_up') for update;
  if not found then raise exception 'order_not_found' using errcode = 'P0002'; end if;
  if not public.receipt_reader_ready() then raise exception 'receipt_reader_off' using errcode = 'P0001'; end if;
  if length(coalesce(p_photo, '')) > 11000000 then raise exception 'photo_too_big' using errcode = 'P0001'; end if;
  begin
    v_photo := decode(p_photo, 'base64');
  exception when others then v_photo := null;
  end;
  if v_photo is null or not (substr(v_photo, 1, 3) = '\xffd8ff' or substr(v_photo, 1, 4) = '\x89504e47'
     or (substr(v_photo, 1, 4) = '\x52494646' and substr(v_photo, 9, 4) = '\x57454250')) then
    raise exception 'invalid_photo' using errcode = 'P0001';
  end if;

  delete from public.receipt_reads where created_at < now() - interval '15 minutes';
  if (select count(*) from public.receipt_reads r where r.order_id = p_order) >= 6
     or (select count(*) from public.receipt_reads r where r.courier_id = auth.uid() and r.state in ('waiting', 'reading')) >= 5 then
    raise exception 'too_many_receipts' using errcode = 'P0001';
  end if;
  insert into public.receipt_reads (shop_id, courier_id, order_id, photo)
  values (v_order.shop_id, auth.uid(), p_order, v_photo) returning id into v_id;
  return v_id;
end $$;

-- What the courier's app made of the text. The customer's address, name and number take the receipt's
-- where it says them, and what the shop had written is kept beside them: a photo can be misread. The
-- amount is filled only when the shop left it empty. Returns what changed: 'address', 'name', 'phone', 'value'.
create function public.courier_fill_from_receipt(
  p_read uuid, p_name text default '', p_phone text default '', p_address text default '',
  p_value numeric default null, p_lat double precision default null, p_lng double precision default null,
  p_rough boolean default true
) returns text[]
language plpgsql security definer set search_path = '' as $$
declare
  v_read public.receipt_reads;
  v_order public.orders;
  v_contact public.order_contacts;
  v_name text := left(trim(coalesce(p_name, '')), 200);
  v_phone text := trim(coalesce(p_phone, ''));
  v_address text := left(trim(coalesce(p_address, '')), 500);
  v_changed text[] := '{}';
  v_pinned boolean;
  v_new_number boolean;
begin
  select * into v_read from public.receipt_reads
   where id = p_read and courier_id = auth.uid() and state = 'done' and applied_at is null for update;
  if not found then raise exception 'receipt_read_not_found' using errcode = 'P0002'; end if;
  select * into v_order from public.orders
   where id = v_read.order_id and courier_id = auth.uid() and status in ('accepted', 'picked_up') for update;
  if not found then raise exception 'order_not_found' using errcode = 'P0002'; end if;
  select * into v_contact from public.order_contacts where order_id = v_order.id for update;
  if not found then return v_changed; end if;

  v_new_number := v_contact.customer_phone = '';
  if v_name <> '' and v_name <> v_contact.customer_name then
    v_contact.shop_name := coalesce(v_contact.shop_name, nullif(v_contact.customer_name, ''));
    v_contact.customer_name := v_name;
    v_changed := v_changed || 'name'::text;
  end if;
  if v_phone ~ '^\+20[0-9]{10}$' and v_phone <> v_contact.customer_phone then
    v_contact.shop_phone := coalesce(v_contact.shop_phone, nullif(v_contact.customer_phone, ''));
    v_contact.customer_phone := v_phone;
    v_changed := v_changed || 'phone'::text;
  end if;
  update public.order_contacts
     set customer_name = v_contact.customer_name, customer_phone = v_contact.customer_phone,
         shop_name = v_contact.shop_name, shop_phone = v_contact.shop_phone
   where order_id = v_order.id;

  if length(v_address) >= 5 and v_address <> v_order.dropoff_address then
    update public.orders set shop_address = coalesce(shop_address, dropoff_address), dropoff_address = v_address where id = v_order.id;
    v_changed := v_changed || 'address'::text;
  end if;
  -- A pin that the shop or the customer put stays. Without one, or with a guessed one, the receipt's place.
  if public.valid_point(p_lat, p_lng) and (v_order.dropoff_rough or public.order_has_no_pin(v_order.id)) then
    update public.orders
       set dropoff_location = extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography,
           dropoff_rough = coalesce(p_rough, true)
     where id = v_order.id;
  end if;
  if v_order.value_unknown and p_value > 0 and p_value <= 1000000 then
    update public.orders set order_value_egp = round(p_value, 2), value_unknown = false where id = v_order.id;
    v_changed := v_changed || 'value'::text;
    perform public.send_push(public.shop_push_tokens(v_order.shop_id), 'قيمة الأوردر من الريسيت',
      'اتكتبت ' || trim_scale(round(p_value, 2))::text || ' جنيه من صورة الطيار. راجعها.',
      jsonb_build_object('order_id', v_order.id, 'status', v_order.status));
  end if;

  if v_contact.customer_phone ~ '^\+[0-9]{10,15}$' and v_changed <> '{}' then
    select * into v_order from public.orders where id = v_order.id;
    select not (v_order.dropoff_rough or public.order_has_no_pin(v_order.id)) into v_pinned;
    -- Counted here only when the shop wrote no number: with one, its order counted already.
    perform public.remember_customer(v_order.shop_id, v_contact.customer_phone, v_contact.customer_name, v_order.dropoff_address,
      case when v_pinned then extensions.st_y(v_order.dropoff_location::extensions.geometry) end,
      case when v_pinned then extensions.st_x(v_order.dropoff_location::extensions.geometry) end,
      v_new_number);
  end if;

  update public.receipt_reads set applied_at = now() where id = p_read;
  -- So that the shop's and the courier's screens read the order again, also when only the contact changed.
  update public.orders set receipt_at = receipt_at where id = v_order.id;
  return v_changed;
end $$;

revoke execute on function public.courier_read_receipt(uuid, text),
  public.courier_fill_from_receipt(uuid, text, text, text, numeric, double precision, double precision, boolean)
from anon, public;
grant execute on function public.courier_read_receipt(uuid, text),
  public.courier_fill_from_receipt(uuid, text, text, text, numeric, double precision, double precision, boolean)
to authenticated;
