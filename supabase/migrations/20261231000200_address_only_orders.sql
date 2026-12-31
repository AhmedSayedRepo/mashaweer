-- A shop can ask for a courier with the address alone. The customer's name and number are optional, and so
-- is the order's value: left empty, it is "not written yet" (not zero) until a receipt says it.
-- A courier holds at most five orders.

create or replace function pg_temp.patch(p_function regprocedure, p_from text, p_to text) returns void
language plpgsql as $$
declare v_old text := pg_get_functiondef(p_function); v_new text := replace(v_old, p_from, p_to);
begin
  if v_new = v_old then raise exception 'nothing to change in %', p_function; end if;
  execute v_new;
end $$;

-- ------------------------------------------------------ address only
alter table public.order_contacts drop constraint order_contacts_customer_phone_check;
alter table public.order_contacts alter column customer_phone set default '';

alter table public.orders add column value_unknown boolean not null default false;
grant select (value_unknown) on public.orders to authenticated;

do $$
declare v_create regprocedure; v_request regprocedure;
begin
  select p.oid into strict v_create from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'create_order';
  perform pg_temp.patch(v_create, 'values (v_order.id, left(p_customer_phone, 30),',
    'values (v_order.id, left(trim(coalesce(p_customer_phone, '''')), 30),');
  select p.oid into strict v_request from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'request_courier';
  -- The app sends null for a value left empty. An app not updated yet always sends a number.
  perform pg_temp.patch(v_request, 'if v_rough then',
    'if p_order_value is null then
    update public.orders set value_unknown = true where id = v_order.id returning * into v_order;
  end if;
  if v_rough then');
end $$;

-- ------------------------------------------------------ five in hand
select pg_temp.patch('public.accept_order(uuid)', 'status in (''accepted'', ''picked_up'')) >= 10 then',
  'status in (''accepted'', ''picked_up'')) >= 5 then');
select pg_temp.patch('public.can_take_another(uuid)', 'status in (''accepted'', ''picked_up'')) < 10;',
  'status in (''accepted'', ''picked_up'')) < 5;');

