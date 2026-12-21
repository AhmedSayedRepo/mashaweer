-- Helpers that take someone else's id (or are only needed inside other SECURITY DEFINER
-- functions) must not be callable through /rest/v1/rpc. The ones RLS policies use stay
-- executable, and they only ever answer about the caller (auth.uid()).

revoke execute on function public.courier_has_day_pass(uuid) from authenticated;
revoke execute on function public.shop_has_active_subscription(uuid) from authenticated;
revoke execute on function public.setting_int(text) from authenticated;
revoke execute on function public.my_courier_zone() from authenticated;

alter function public.cairo_today() set search_path = '';
