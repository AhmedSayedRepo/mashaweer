-- The shop often writes to the customer as soon as a courier accepts, not only at pickup: both
-- notifications now offer the message, and pressing either opens WhatsApp with the text ready.

-- What a press on the shop's notification does, in words. Null when there is no number to send to.
create function public.share_offer(p_order uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case when public.setting_int('delivery_code_required') = 1
              then ' دوس هنا تبعت للعميل كود التسليم واللينك.'
              else ' دوس هنا تبعت للعميل لينك المتابعة.' end
    from public.order_contacts where order_id = p_order and customer_phone is not null
$$;
revoke execute on function public.share_offer(uuid) from anon, authenticated, public;

-- Changed in the function as it stands, not repeated here.
do $$
declare
  v_old text := pg_get_functiondef('public.notify_order_change()'::regprocedure);
  v_accepted text;
  v_new text;
begin
  v_accepted := replace(v_old, $a$|| ' جاي يستلم.', v_data);$a$,
    $b$|| ' جاي يستلم.' || coalesce(public.share_offer(new.id), ''),
      v_data || jsonb_build_object('share', public.share_offer(new.id) is not null));$b$);
  v_new := regexp_replace(v_accepted, $a$\|\| ' استلم الأوردر' \|\| case.*?customer_phone is not null\)\)\);$a$,
    $b$|| ' استلم الأوردر.' || coalesce(public.share_offer(new.id), ' وهو في الطريق.'),
      v_data || jsonb_build_object('share', public.share_offer(new.id) is not null));$b$);
  if v_accepted = v_old or v_new = v_accepted then raise exception 'nothing to change in notify_order_change'; end if;
  execute v_new;
end $$;
