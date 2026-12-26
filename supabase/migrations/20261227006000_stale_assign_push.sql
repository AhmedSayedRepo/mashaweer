-- "الإدارة ادّتك أوردر" once reached a courier's phone minutes after the order was delivered, although
-- it had been sent the moment the admin gave them the order. Such a notification is only worth
-- showing while the pickup is still ahead:
--  * Its data says it is an assignment and which one, so the phone can drop it after the pickup.
--  * A "ttl" in a push's data is passed to Google, which then gives up on it after that many seconds
--    instead of four weeks. The assignment asks for ten minutes.

create or replace function public.send_push(p_tokens text[], p_title text, p_body text, p_data jsonb)
returns void
language plpgsql security definer set search_path = '' as $$
declare v_messages jsonb;
begin
  if coalesce(array_length(p_tokens, 1), 0) = 0 then return; end if;
  if not exists (select 1 from pg_catalog.pg_extension where extname = 'pg_net') then return; end if;
  select jsonb_agg(jsonb_build_object(
           'to', t, 'title', chr(8207) || p_title, 'body', chr(8207) || p_body, 'data', p_data,
           'sound', 'default', 'priority', 'high', 'channelId', 'orders')
         || case when jsonb_typeof(p_data -> 'ttl') = 'number'
                 then jsonb_build_object('ttl', p_data -> 'ttl') else '{}'::jsonb end)
    into v_messages
    from unnest(p_tokens) t;
  execute 'select net.http_post(url := $1, body := $2, headers := $3)'
    using 'https://exp.host/--/api/v2/push/send', v_messages,
          '{"Content-Type": "application/json", "Accept": "application/json"}'::jsonb;
exception when others then
  raise warning 'send_push failed: %', sqlerrm;
end $$;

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
