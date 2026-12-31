-- The courier's terms. The text is in the apps and the website (packages/shared/src/courier-terms.ts); the
-- numbers in it are the admin's, so they are read from here. Nothing is deducted by the database: the
-- terms say what may be, and the admin applies it.

-- `cut` is the share of a late restaurant order's delivery fee, `minutes` how long is late, and `accepted`
-- whether the courier who asks has agreed to that share.
create function public.courier_terms() returns table (cut integer, minutes integer, accepted boolean)
language sql stable security definer set search_path = '' as $$
  select public.setting_int('late_restaurant_cut_pct'), public.setting_int('delivery_sla_min'),
         coalesce((select c.terms_cut_pct = public.setting_int('late_restaurant_cut_pct')
                     from public.couriers c where c.id = auth.uid()), false)
$$;
revoke execute on function public.courier_terms() from public;
grant execute on function public.courier_terms() to anon, authenticated;

create function public.accept_courier_terms(p_cut integer) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_cut is distinct from public.setting_int('late_restaurant_cut_pct') then
    raise exception 'terms_not_accepted' using errcode = 'P0001';
  end if;
  update public.couriers set terms_accepted_at = now(), terms_cut_pct = p_cut where id = auth.uid();
  if not found then raise exception 'user_not_found' using errcode = 'P0002'; end if;
end $$;
revoke execute on function public.accept_courier_terms(integer) from anon, public;
grant execute on function public.accept_courier_terms(integer) to authenticated;
