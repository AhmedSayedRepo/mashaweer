-- The super admin can work in any shop: they add their own shop-app number to it, sign in to the shop app
-- with that number like any employee, and take it off again. One shop at a time, because a person works
-- in one shop. What the shop pays and its list of employees stay with its owner.

-- Whose own row this is. Empty on every employee a shop added itself.
alter table public.shop_staff add column admin_id uuid references public.profiles (id) on delete set null;

-- The owner's ten employees do not include the admin.
do $$
declare
  v_old text := pg_get_functiondef('public.add_shop_staff(text, text)'::regprocedure);
  v_new text := replace(v_old, 'from public.shop_staff where shop_id = v_shop) >= 10',
                               'from public.shop_staff where shop_id = v_shop and admin_id is null) >= 10');
begin
  if v_new = v_old then raise exception 'nothing to change in add_shop_staff'; end if;
  execute v_new;
end $$;

-- Where the super admin is now, if anywhere.
create function public.super_admin_shop_row()
returns table (shop_id uuid, shop_name text, phone text, joined boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_super_admin() then raise exception 'super_admin_only' using errcode = '42501'; end if;
  return query
    select t.shop_id, s.name, t.phone, t.user_id is not null
      from public.shop_staff t join public.shops s on s.id = t.shop_id
     where t.admin_id = auth.uid();
end $$;

-- The number is joined to an account only as any employee's is: by signing in to the shop app with it and
-- accepting. Moving to another shop with the same number keeps what was accepted.
create function public.super_admin_join_shop(p_shop uuid, p_phone text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_phone text := public.phone_digits(p_phone); v_user uuid;
begin
  if not public.is_super_admin() then raise exception 'super_admin_only' using errcode = '42501'; end if;
  if v_phone !~ '^201[0125][0-9]{8}$' then raise exception 'invalid_own_number' using errcode = 'P0001'; end if;
  -- Locked so two sends at once cannot leave the admin in two shops.
  perform 1 from public.profiles where id = auth.uid() for update;
  if not exists (select 1 from public.shops where id = p_shop) then
    raise exception 'shop_not_found' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.shop_staff where shop_id = p_shop and phone = v_phone and admin_id = auth.uid()) then
    return;
  end if;
  if exists (select 1 from public.shop_staff where shop_id = p_shop and phone = v_phone) then
    raise exception 'staff_exists' using errcode = 'P0001';
  end if;
  -- A number that is a shop's owner, a courier, or an employee somewhere cannot also be this one. The
  -- message does not say which.
  if exists (select 1 from public.shops s join public.profiles p on p.id = s.owner_id where public.phone_digits(p.phone) = v_phone)
     or exists (select 1 from public.couriers c join public.profiles p on p.id = c.id where public.phone_digits(p.phone) = v_phone)
     or exists (select 1 from public.account_invites where phone = v_phone)
     or exists (select 1 from public.shop_staff
                 where phone = v_phone and user_id is not null and admin_id is distinct from auth.uid()) then
    raise exception 'own_number_unusable' using errcode = 'P0001';
  end if;
  select user_id into v_user from public.shop_staff where admin_id = auth.uid() and phone = v_phone;
  delete from public.shop_staff where admin_id = auth.uid();
  insert into public.shop_staff (shop_id, phone, name, user_id, admin_id)
  values (p_shop, v_phone, 'إدارة مشاوير', v_user, auth.uid());
end $$;

-- Only the super admin's own row.
create function public.super_admin_leave_shop(p_shop uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_super_admin() then raise exception 'super_admin_only' using errcode = '42501'; end if;
  delete from public.shop_staff where shop_id = p_shop and admin_id = auth.uid();
  if not found then raise exception 'staff_not_found' using errcode = 'P0002'; end if;
end $$;

-- In the admin log, like the other things an admin does.
create trigger shop_staff_admin_log after insert or delete on public.shop_staff
  for each row execute function public.log_admin_action('shop_id', 'admin_id');

revoke execute on function public.super_admin_shop_row(), public.super_admin_join_shop(uuid, text),
  public.super_admin_leave_shop(uuid)
from anon, public;
grant execute on function public.super_admin_shop_row(), public.super_admin_join_shop(uuid, text),
  public.super_admin_leave_shop(uuid)
to authenticated;
