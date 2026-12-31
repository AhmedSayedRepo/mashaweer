-- No code at the door, and for now nothing goes to a shop's customer: no mail, no WhatsApp, no link.
-- What did it stays in place, and app_settings 'customer_messages' = 1 turns it back on.

insert into public.app_settings (key, value) values ('customer_messages', '0')
on conflict (key) do update set value = excluded.value, updated_at = now();
update public.app_settings set value = '0', updated_at = now()
 where key = 'delivery_code_required' and value is distinct from '0'::jsonb;

create function public.customer_messages_on() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.setting_int('customer_messages') = 1, false)
$$;
-- The apps ask it, to show or hide what writes to a customer.
revoke execute on function public.customer_messages_on() from anon, public;
grant execute on function public.customer_messages_on() to authenticated;

create or replace function pg_temp.patch(p_function regprocedure, p_from text, p_to text) returns void
language plpgsql as $$
declare v_old text := pg_get_functiondef(p_function); v_new text := replace(v_old, p_from, p_to);
begin
  if v_new = v_old then raise exception 'nothing to change in %', p_function; end if;
  execute v_new;
end $$;

-- The mail and the WhatsApp message at pickup.
drop trigger orders_pickup_mail on public.orders;
create trigger orders_pickup_mail
  after update of status on public.orders
  for each row when (new.status = 'picked_up' and old.status is distinct from 'picked_up' and public.customer_messages_on())
  execute function public.queue_pickup_mail();
drop trigger orders_on_the_way_message on public.orders;
create trigger orders_on_the_way_message
  after update of status on public.orders
  for each row when (new.status = 'picked_up' and old.status is distinct from 'picked_up' and public.customer_messages_on())
  execute function public.queue_on_the_way_message();

-- The shop's notification no longer offers to write to the customer.
create or replace function public.share_offer(p_order uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case when public.setting_int('delivery_code_required') = 1
              then ' دوس هنا تبعت للعميل كود التسليم واللينك.'
              else ' دوس هنا تبعت للعميل لينك المتابعة.' end
    from public.order_contacts
   where order_id = p_order and coalesce(customer_phone, '') <> '' and public.customer_messages_on()
$$;

-- Apps that weren't updated yet: their buttons find nothing to send.
select pg_temp.patch('public.shop_order_share(uuid)', 'where o.id = p_order;', 'where o.id = p_order and public.customer_messages_on();');
select pg_temp.patch('public.request_customer_location(text)',
  'if coalesce(p_phone, '''') !~',
  'if not public.customer_messages_on() then raise exception ''customer_messages_off'' using errcode = ''P0001''; end if;
  if coalesce(p_phone, '''') !~');
