-- When the courier picks up, the shop's notification offers to send the customer the message: pressing
-- it opens WhatsApp with the text ready. "share" in its data tells the app to do so; an order without a
-- customer's number keeps the plain notification. Changed in the function as it stands, not repeated here.
do $$
declare
  v_old text := pg_get_functiondef('public.notify_order_change()'::regprocedure);
  v_new text;
begin
  v_new := regexp_replace(v_old,
    '\|\| '' استلم الأوردر وفي الطريق\.'', v_data\);',
    $new$|| ' استلم الأوردر' || case
        when not exists (select 1 from public.order_contacts where order_id = new.id and customer_phone is not null) then ' وفي الطريق.'
        when public.setting_int('delivery_code_required') = 1 then '. دوس هنا تبعت للعميل كود التسليم واللينك.'
        else '. دوس هنا تبعت للعميل لينك المتابعة.' end,
      v_data || jsonb_build_object('share', exists (select 1 from public.order_contacts where order_id = new.id and customer_phone is not null)));$new$);
  if v_new = v_old then raise exception 'nothing to change in notify_order_change'; end if;
  execute v_new;
end $$;
