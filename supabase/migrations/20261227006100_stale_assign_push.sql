-- "الإدارة ادّتك أوردر" once reached a courier's phone minutes after the order was delivered, although
-- it had been sent the moment the admin gave them the order. Such a notification is only worth
-- showing while the pickup is still ahead:
--  * Its data says it is an assignment and which one, so the phone can drop it after the pickup.
--  * It asks Google to give up on it after ten minutes instead of four weeks ("ttl" in the data,
--    which send_push passes on).

-- The assignment's line, changed where it stands. Text that is not found stops the migration.
do $$
declare v_old text; v_new text;
begin
  select pg_get_functiondef('public.notify_order_change()'::regprocedure) into v_old;
  v_new := replace(v_old,
    $old$'روح استلم من ' || v_shop.name || '.', v_data);$old$,
    $new$'روح استلم من ' || v_shop.name || '.',
        v_data || jsonb_build_object('event', 'assigned',
          'accepted', floor(extract(epoch from new.accepted_at))::bigint, 'ttl', 600));$new$);
  if v_new = v_old then raise exception 'nothing to change in notify_order_change'; end if;
  execute v_new;
end $$;
