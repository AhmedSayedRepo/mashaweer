-- One admin is the owner (the super admin): only they add and remove other admins. Every admin keeps
-- everything an admin could do before, and is_admin() does not change.

-- Who is the super admin, and who was an admin once. Nobody reads or writes it through the API.
create table public.admin_accounts (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  is_super boolean not null default false,
  added_by uuid references public.profiles (id) on delete set null,
  added_at timestamptz not null default now(),
  removed_at timestamptz,
  check (not (is_super and removed_at is not null))
);
revoke all on public.admin_accounts from anon, authenticated;
alter table public.admin_accounts enable row level security;

-- The first admin of the project becomes the super admin. In a new project with no admin yet, see README.
insert into public.admin_accounts (user_id, is_super)
select id, true from public.profiles where role = 'admin' order by created_at, id limit 1;

create function public.is_super_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_admin() and exists (select 1 from public.admin_accounts where user_id = auth.uid() and is_super)
$$;

create function public.admin_list()
returns table (user_id uuid, email text, full_name text, is_super boolean, two_step boolean, last_sign_in_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_super_admin() then raise exception 'super_admin_only' using errcode = '42501'; end if;
  return query
    select p.id, u.email::text, p.full_name, coalesce(a.is_super, false),
           exists (select 1 from auth.mfa_factors f where f.user_id = p.id and f.status = 'verified'),
           u.last_sign_in_at
      from public.profiles p
      join auth.users u on u.id = p.id
      left join public.admin_accounts a on a.user_id = p.id
     where p.role = 'admin'
     order by coalesce(a.is_super, false) desc, coalesce(a.added_at, p.created_at), p.id;
end $$;

-- Before adding: null when the email is free, or the account of an admin removed earlier, who can come
-- back. Any other account is refused, so that nobody's existing sign-in can be turned into an admin's.
create function public.admin_check_email(p_email text) returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare v_user uuid; v_role public.user_role;
begin
  if not public.is_super_admin() then raise exception 'super_admin_only' using errcode = '42501'; end if;
  select u.id, p.role into v_user, v_role
    from auth.users u left join public.profiles p on p.id = u.id
   where lower(u.email) = lower(trim(p_email));
  if not found then return null; end if;
  if v_role = 'admin' then raise exception 'admin_exists' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.admin_accounts where user_id = v_user and removed_at is not null) then
    raise exception 'email_in_use' using errcode = 'P0001';
  end if;
  return v_user;
end $$;

-- Ends every way into the account that was open before now.
create function public.end_admin_sessions(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.push_tokens where user_id = p_user;
  if to_regclass('auth.sessions') is not null then
    execute 'delete from auth.sessions where user_id = $1' using p_user;
  end if;
end $$;

-- Makes an account an admin. The admin-users function creates the sign-in first, then calls this as
-- the super admin who asked.
create function public.admin_grant(p_user uuid, p_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_name text := trim(coalesce(p_name, '')); v_role public.user_role;
begin
  if not public.is_super_admin() then raise exception 'super_admin_only' using errcode = '42501'; end if;
  if length(v_name) not between 1 and 80 then raise exception 'invalid_admin' using errcode = 'P0001'; end if;
  select role into v_role from public.profiles where id = p_user for update;
  if not found then raise exception 'user_not_found' using errcode = 'P0002'; end if;
  if v_role = 'admin' then raise exception 'admin_exists' using errcode = 'P0001'; end if;
  if exists (select 1 from public.shops where owner_id = p_user)
     or exists (select 1 from public.couriers where id = p_user)
     or exists (select 1 from public.shop_staff where user_id = p_user) then
    raise exception 'email_in_use' using errcode = 'P0001';
  end if;
  perform public.end_admin_sessions(p_user);
  -- Someone coming back starts again: an authenticator app on a lost phone must not lock them out.
  delete from auth.mfa_factors where user_id = p_user;
  insert into public.admin_accounts (user_id, added_by) values (p_user, auth.uid())
  on conflict (user_id) do update set added_by = excluded.added_by, added_at = now(), removed_at = null;
  update public.profiles set role = 'admin', full_name = v_name where id = p_user;
end $$;

-- The account stays, so the admin log still says who did what, but it is no longer an admin's.
create function public.admin_remove(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_super_admin() then raise exception 'super_admin_only' using errcode = '42501'; end if;
  if p_user = auth.uid() or exists (select 1 from public.admin_accounts where user_id = p_user and is_super) then
    raise exception 'cannot_remove_super_admin' using errcode = 'P0001';
  end if;
  update public.profiles set role = 'shop' where id = p_user and role = 'admin';
  if not found then raise exception 'user_not_found' using errcode = 'P0002'; end if;
  insert into public.admin_accounts (user_id, removed_at) values (p_user, now())
  on conflict (user_id) do update set removed_at = excluded.removed_at;
  perform public.end_admin_sessions(p_user);
end $$;

revoke execute on function public.end_admin_sessions(uuid) from anon, authenticated, public;
revoke execute on function public.is_super_admin(), public.admin_list(), public.admin_check_email(text),
  public.admin_grant(uuid, text), public.admin_remove(uuid)
from anon, public;
grant execute on function public.is_super_admin(), public.admin_list(), public.admin_check_email(text),
  public.admin_grant(uuid, text), public.admin_remove(uuid)
to authenticated;
