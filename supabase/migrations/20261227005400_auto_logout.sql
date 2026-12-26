-- The apps and the dashboard sign out whoever has not touched them for a while, in the hours the admin
-- chose: at the start, an hour of quiet between midnight and six. Each app does it itself; a courier
-- on shift or with an order, and a shop with an open order, stay signed in.

insert into public.app_settings (key, value) values
  ('auto_logout', '{"shop": true, "courier": true, "admin": true, "idle_min": 60, "from": 0, "to": 6}')
on conflict (key) do nothing;

create function public.admin_save_auto_logout(p_shop boolean, p_courier boolean, p_admin boolean, p_idle_min integer, p_from integer, p_to integer)
returns void language plpgsql security definer set search_path = '' as $$
declare v jsonb;
begin
  if not public.is_admin() then raise exception 'admin_only' using errcode = '42501'; end if;
  if (p_shop is not null and p_courier is not null and p_admin is not null
      and p_idle_min between 5 and 720 and p_from between 0 and 23 and p_to between 0 and 23) is not true then
    raise exception 'invalid_auto_logout' using errcode = 'P0001';
  end if;
  v := jsonb_build_object('shop', p_shop, 'courier', p_courier, 'admin', p_admin, 'idle_min', p_idle_min, 'from', p_from, 'to', p_to);
  update public.app_settings set value = v, updated_at = now()
   where key = 'auto_logout' and value is distinct from v;
end $$;

revoke execute on function public.admin_save_auto_logout(boolean, boolean, boolean, integer, integer, integer) from anon, public;
grant execute on function public.admin_save_auto_logout(boolean, boolean, boolean, integer, integer, integer) to authenticated;
