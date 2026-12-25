-- How notifications read on the phone:
--  * Every title and line starts with a right-to-left mark, so one that begins with a number or a
--    Latin name is still aligned as Arabic.
--  * A new order says its pay in the title ("أوردر جديد · 30 جنيه", not "30.00") and the shop below.

create or replace function public.send_push(p_tokens text[], p_title text, p_body text, p_data jsonb)
returns void
language plpgsql security definer set search_path = '' as $$
declare v_messages jsonb;
begin
  if coalesce(array_length(p_tokens, 1), 0) = 0 then return; end if;
  if not exists (select 1 from pg_catalog.pg_extension where extname = 'pg_net') then return; end if;
  select jsonb_agg(jsonb_build_object(
           'to', t, 'title', chr(8207) || p_title, 'body', chr(8207) || p_body, 'data', p_data,
           'sound', 'default', 'priority', 'high', 'channelId', 'orders'))
    into v_messages
    from unnest(p_tokens) t;
  execute 'select net.http_post(url := $1, body := $2, headers := $3)'
    using 'https://exp.host/--/api/v2/push/send', v_messages,
          '{"Content-Type": "application/json", "Accept": "application/json"}'::jsonb;
exception when others then
  raise warning 'send_push failed: %', sqlerrm;
end $$;

-- The functions that announce a waiting order, changed as they stand. An expression that is not
-- found stops the migration.
do $$
declare c record; v_old text; v_new text;
begin
  for c in select * from (values
      ('notify_order_change',
       $old$'أوردر جديد',\s+v_shop\.name \|\| ' · ' \|\| new\.delivery_fee_egp::text \|\| ' جنيه',$old$,
       $new$'أوردر جديد · ' || trim_scale(new.delivery_fee_egp)::text || ' جنيه', 'من ' || v_shop.name,$new$),
      ('widen_dispatch',
       $old$'أوردر مستني طيار',\s+v\.name \|\| ' · ' \|\| v\.delivery_fee_egp::text \|\| ' جنيه',$old$,
       $new$'أوردر مستني طيار · ' || trim_scale(v.delivery_fee_egp)::text || ' جنيه', 'من ' || v.name,$new$),
      ('advance_offers',
       $old$v_title, v\.name \|\| ' · ' \|\| v\.delivery_fee_egp::text \|\| ' جنيه',$old$,
       $new$v_title || ' · ' || trim_scale(v.delivery_fee_egp)::text || ' جنيه', 'من ' || v.name,$new$)
    ) t (name, old_text, new_text)
  loop
    select pg_get_functiondef(p.oid) into strict v_old from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = c.name;
    v_new := regexp_replace(v_old, c.old_text, c.new_text);
    if v_new = v_old then raise exception 'nothing to change in %', c.name; end if;
    execute v_new;
  end loop;
end $$;
