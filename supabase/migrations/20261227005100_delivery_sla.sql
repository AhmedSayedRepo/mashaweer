-- How long a shop's order may take, from the shop asking for a courier until the customer has it.
-- One standard time for all shops, and a shop can have its own. An order past its time is coloured in
-- the apps and reported once to the shop and the admins. The alerts for each step it is stuck in stay.

insert into public.app_settings (key, value) values ('delivery_sla_min', '45') on conflict (key) do nothing;

-- Null: the standard time.
alter table public.shops add column sla_minutes integer check (sla_minutes between 5 and 240);

drop trigger shops_admin_log on public.shops;
create trigger shops_admin_log after update or delete on public.shops
  for each row execute function public.log_admin_action('status', 'name', 'owner_id', 'category', 'address_text', 'zone_id', 'sla_minutes');

create function public.admin_set_shop_sla(p_shop uuid, p_minutes integer) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admin_only' using errcode = '42501'; end if;
  if p_minutes is not null and p_minutes not between 5 and 240 then
    raise exception 'invalid_sla' using errcode = 'P0001';
  end if;
  update public.shops set sla_minutes = p_minutes where id = p_shop;
  if not found then raise exception 'shop_not_found' using errcode = 'P0001'; end if;
end $$;

create function public.admin_save_delivery_sla(p_minutes integer) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admin_only' using errcode = '42501'; end if;
  if (p_minutes between 5 and 240) is not true then raise exception 'invalid_sla' using errcode = 'P0001'; end if;
  update public.app_settings set value = to_jsonb(p_minutes), updated_at = now()
   where key = 'delivery_sla_min' and value is distinct from to_jsonb(p_minutes);
end $$;

-- As before, and then the orders past their shop's time.
create or replace function public.alert_late_orders() returns integer
language plpgsql security definer set search_path = '' as $$
declare v record; v_body text; n integer := 0;
begin
  for v in
    select o.id, o.status, o.shop_id, o.courier_id, s.name, x.minutes,
           coalesce(nullif(trim(p.full_name), ''), 'الطيار') as courier
      from public.orders o
      join public.shops s on s.id = o.shop_id
      left join public.profiles p on p.id = o.courier_id
      cross join lateral (select
        case o.status when 'requested' then public.setting_int('late_accept_min')
                      when 'accepted' then public.setting_int('late_pickup_min')
                      else public.setting_int('late_delivery_min') end as minutes,
        case o.status when 'requested' then o.requested_at when 'accepted' then o.accepted_at else o.picked_up_at end as since) x
     where o.status in ('requested', 'accepted', 'picked_up')
       and x.since <= now() - make_interval(mins => x.minutes)
       and x.since > now() - interval '1 day'
  loop
    if public.first_time(concat_ws(':', 'late', v.id, v.status, v.courier_id)) then
      n := n + 1;
      v_body := case v.status
        when 'requested' then 'لسه مفيش طيار قبل الأوردر بعد ' || public.minutes_ar(v.minutes) || '.'
        when 'accepted' then v.courier || ' قبل الأوردر من ' || public.minutes_ar(v.minutes) || ' ولسه ما استلمهوش.'
        else 'الأوردر مع ' || v.courier || ' من ' || public.minutes_ar(v.minutes) || ' ولسه ما اتسلّمش.' end;
      perform public.send_push(public.shop_push_tokens(v.shop_id), 'أوردر متأخر', v_body,
        jsonb_build_object('order_id', v.id, 'status', v.status));
      perform public.send_push(public.admin_push_tokens(), 'أوردر متأخر · ' || v.name, v_body,
        jsonb_build_object('order_id', v.id, 'status', v.status));
    end if;
  end loop;

  for v in
    select o.id, o.status, o.shop_id, s.name, coalesce(s.sla_minutes, public.setting_int('delivery_sla_min')) as minutes
      from public.orders o
      join public.shops s on s.id = o.shop_id
     where o.status in ('requested', 'accepted', 'picked_up')
       and o.requested_at <= now() - make_interval(mins => coalesce(s.sla_minutes, public.setting_int('delivery_sla_min')))
       and o.requested_at > now() - interval '1 day'
  loop
    -- Once for each order, whatever step it is in.
    if public.first_time(concat_ws(':', 'sla', v.id)) then
      n := n + 1;
      v_body := 'عدّى مهلة الـ ' || public.minutes_ar(v.minutes) || ' ولسه ما اتسلّمش.';
      perform public.send_push(public.shop_push_tokens(v.shop_id), 'أوردر عدّى المهلة', v_body,
        jsonb_build_object('order_id', v.id, 'status', v.status));
      perform public.send_push(public.admin_push_tokens(), 'أوردر عدّى المهلة · ' || v.name, v_body,
        jsonb_build_object('order_id', v.id, 'status', v.status));
    end if;
  end loop;
  return n;
end $$;

revoke execute on function public.admin_set_shop_sla(uuid, integer), public.admin_save_delivery_sla(integer) from anon, public;
grant execute on function public.admin_set_shop_sla(uuid, integer), public.admin_save_delivery_sla(integer) to authenticated;
