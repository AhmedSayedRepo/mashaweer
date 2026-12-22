-- Two-step sign-in for admins, a permanent record of what admins do, and less room for signed-out logging.

-- ------------------------------------------------------ two-step sign-in
-- An admin who turned on an authenticator app must have used it to sign in (aal2). One who did
-- not still gets in with the password, so applying this locks nobody out.
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')
     and (coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
          or not exists (select 1 from auth.mfa_factors where user_id = auth.uid() and status = 'verified'))
$$;

-- ------------------------------------------------------ what admins did
-- Filled by triggers, so it holds whichever way the change was made. No one can edit it through the API.
create table public.admin_actions (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor_id uuid references public.profiles (id) on delete set null,
  -- table.operation, e.g. shops.update
  action text not null,
  target_id text,
  -- {"column": [before, after]}
  details jsonb not null default '{}'
);
create index admin_actions_at on public.admin_actions (at desc);
revoke all on public.admin_actions from anon, authenticated;
grant select on public.admin_actions to authenticated;
alter table public.admin_actions enable row level security;
create policy admin_actions_admin on public.admin_actions for select to authenticated using ((select public.is_admin()));

-- The trigger's arguments are the columns worth recording.
create function public.log_admin_action() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_old jsonb := case when tg_op = 'INSERT' then '{}'::jsonb else to_jsonb(old) end;
  v_new jsonb := case when tg_op = 'DELETE' then '{}'::jsonb else to_jsonb(new) end;
  v_details jsonb;
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and role = 'admin') then return null; end if;
  select jsonb_object_agg(c, jsonb_build_array(v_old -> c, v_new -> c)) into v_details
    from unnest(tg_argv) c where v_old -> c is distinct from v_new -> c;
  if v_details is null then return null; end if;
  insert into public.admin_actions (actor_id, action, target_id, details)
  values (auth.uid(), tg_table_name || '.' || lower(tg_op),
          coalesce(v_new ->> 'id', v_old ->> 'id', v_new ->> 'key', v_old ->> 'key'), v_details);
  return null;
end $$;
revoke execute on function public.log_admin_action() from anon, authenticated, public;

create trigger shops_admin_log after update or delete on public.shops
  for each row execute function public.log_admin_action('status', 'name', 'owner_id');
create trigger couriers_admin_log after update or delete on public.couriers
  for each row execute function public.log_admin_action('status', 'plate_number');
create trigger profiles_admin_log after update or delete on public.profiles
  for each row execute function public.log_admin_action('role');
create trigger orders_admin_log after update or delete on public.orders
  for each row execute function public.log_admin_action('status', 'courier_id');
create trigger subscriptions_admin_log after insert or update or delete on public.subscriptions
  for each row execute function public.log_admin_action('shop_id', 'amount_egp', 'starts_on', 'ends_on', 'method');
create trigger day_passes_admin_log after insert or update or delete on public.courier_day_passes
  for each row execute function public.log_admin_action('courier_id', 'amount_egp', 'pass_date', 'method');
create trigger settings_admin_log after insert or update or delete on public.app_settings
  for each row execute function public.log_admin_action('key', 'value');

-- The newest actions, with the names the dashboard shows.
create function public.admin_action_log(p_limit integer default 100)
returns table (id bigint, at timestamptz, actor text, action text, target_name text, details jsonb)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admin_only' using errcode = '42501'; end if;
  return query
    select a.id, a.at,
           coalesce(nullif(p.full_name, ''), u.email::text, 'أدمن'),
           a.action,
           coalesce(
             case split_part(a.action, '.', 1)
               when 'shops' then (select s.name from public.shops s where s.id::text = a.target_id)
               when 'orders' then (select s.name from public.orders o join public.shops s on s.id = o.shop_id where o.id::text = a.target_id)
               when 'subscriptions' then (select s.name from public.shops s where s.id::text = coalesce(a.details -> 'shop_id' ->> 1, a.details -> 'shop_id' ->> 0))
               when 'courier_day_passes' then (select coalesce(nullif(c.full_name, ''), c.phone) from public.profiles c
                                                where c.id::text = coalesce(a.details -> 'courier_id' ->> 1, a.details -> 'courier_id' ->> 0))
               when 'app_settings' then a.target_id
               else (select coalesce(nullif(c.full_name, ''), c.phone) from public.profiles c where c.id::text = a.target_id)
             end, '—'),
           a.details
      from public.admin_actions a
      left join public.profiles p on p.id = a.actor_id
      left join auth.users u on u.id = a.actor_id
     order by a.at desc, a.id desc
     limit least(greatest(p_limit, 1), 500);
end $$;
revoke execute on function public.admin_action_log(integer) from anon, public;
grant execute on function public.admin_action_log(integer) to authenticated;

-- ------------------------------------------------------ signed-out logging
-- As before, but a signed-out sender gets 2 KB of data per event and half of the table.
create or replace function public.log_events(p_context jsonb, p_events jsonb) returns integer
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_user uuid := (select id from public.profiles where id = auth.uid());
  v_recent integer;
  v_room integer;
  v_full boolean;
  v_count integer;
begin
  if jsonb_typeof(p_events) is distinct from 'array' or jsonb_typeof(p_context) is distinct from 'object'
     or coalesce(p_context ->> 'app', '') not in ('shop', 'courier', 'admin_mobile', 'admin_web') then
    return 0;
  end if;

  if random() < 0.01 then perform public.purge_app_logs(); end if;

  select count(*) into v_recent from public.app_logs
   where user_id is not distinct from v_user and app <> 'server' and created_at > now() - interval '1 hour';
  v_room := public.setting_int(case when v_user is null then 'log_max_anon_hour' else 'log_max_per_user_hour' end) - v_recent;
  if v_room <= 0 then return 0; end if;
  -- Signed-out senders stop at half the table, so they can't push out what users' apps report.
  v_full := pg_catalog.pg_total_relation_size('public.app_logs')
            > public.setting_int('log_max_table_mb') * 1048576::bigint / case when v_user is null then 2 else 1 end;

  -- A full table still takes problems from signed-in users, never anything else.
  if v_full and v_user is null then return 0; end if;

  insert into public.app_logs (occurred_at, app, level, event, message, screen, data, user_id, session_id, install_id, app_version, device)
  select
    -- A phone with a wrong clock must not hide its events or keep them on top.
    case when t.at between now() - interval '7 days' and now() + interval '5 minutes' then t.at else now() end,
    p_context ->> 'app',
    e ->> 'level',
    left(e ->> 'event', 80),
    left(coalesce(e ->> 'message', ''), 1000),
    left(e ->> 'screen', 120),
    case when jsonb_typeof(e -> 'data') = 'object' and length((e -> 'data')::text) <= case when v_user is null then 2000 else 16000 end then e -> 'data'
         when e ? 'data' then '{"dropped": "too_big"}'::jsonb
         else '{}'::jsonb end,
    v_user,
    left(coalesce(e ->> 'session', p_context ->> 'session'), 40),
    left(p_context ->> 'install', 40),
    left(p_context ->> 'version', 80),
    left(p_context ->> 'device', 120)
  from (
    select value as e from jsonb_array_elements(p_events) with ordinality as x(value, n)
     where jsonb_typeof(value) = 'object'
       and value ->> 'level' in ('info', 'warn', 'error', 'fatal')
       and coalesce(value ->> 'event', '') <> ''
       and (not v_full or value ->> 'level' <> 'info')
     order by n
     limit least(100, v_room)
  ) s
  cross join lateral (select public.safe_timestamptz(e ->> 'at') as at) t;
  get diagnostics v_count = row_count;
  return v_count;
end $$;
