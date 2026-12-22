-- App logs: what happened in every app (actions, failures, crashes), so a problem can be traced
-- to its cause. Apps write through log_events() only; admins read. Phone numbers, names and
-- addresses are never sent (see packages/shared/src/logging.ts).

create table public.app_logs (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  -- The phone's own clock when it happened; events can arrive late (offline, or after a crash).
  occurred_at timestamptz not null,
  app text not null check (app in ('shop', 'courier', 'admin_mobile', 'admin_web', 'server')),
  level text not null check (level in ('info', 'warn', 'error', 'fatal')),
  event text not null,
  message text not null default '',
  screen text,
  data jsonb not null default '{}',
  user_id uuid references public.profiles (id) on delete set null,
  -- One run of the app, and one installation of it.
  session_id text,
  install_id text,
  app_version text,
  device text,
  -- Same problem = same fingerprint: ids and numbers are taken out of the message.
  fingerprint text not null generated always as (
    md5(app || '|' || event || '|' ||
        regexp_replace(regexp_replace(message, '[0-9a-f]{8}-[0-9a-f-]{27}', '#', 'gi'), '[0-9]+', '#', 'g'))
  ) stored
);
create index app_logs_occurred on public.app_logs (occurred_at desc);
create index app_logs_created on public.app_logs (created_at);
create index app_logs_problems on public.app_logs (occurred_at desc) where level <> 'info';
create index app_logs_fingerprint on public.app_logs (fingerprint, occurred_at desc);
create index app_logs_session on public.app_logs (session_id, occurred_at);
create index app_logs_user on public.app_logs (user_id, created_at desc);

revoke all on public.app_logs from anon, authenticated;
grant select on public.app_logs to authenticated;
alter table public.app_logs enable row level security;
create policy app_logs_admin on public.app_logs for select to authenticated using ((select public.is_admin()));

insert into public.app_settings (key, value) values
  ('log_info_retention_days', '14'),
  ('log_problem_retention_days', '90'),
  ('log_max_per_user_hour', '3000'),
  ('log_max_anon_hour', '1000'),
  ('log_max_table_mb', '200');

-- Keeps the table small. Called now and then by log_events, so it needs no scheduler.
create function public.purge_app_logs() returns void
language sql security definer set search_path = '' as $$
  delete from public.app_logs
   where (level = 'info' and created_at < now() - make_interval(days => public.setting_int('log_info_retention_days')))
      or created_at < now() - make_interval(days => public.setting_int('log_problem_retention_days'));
$$;
revoke execute on function public.purge_app_logs() from anon, authenticated, public;

create function public.safe_timestamptz(p text) returns timestamptz
language plpgsql stable set search_path = '' as $$
begin
  return p::timestamptz;
exception when others then
  return null;
end $$;
revoke execute on function public.safe_timestamptz(text) from anon, authenticated, public;

-- Saves a batch of events and returns how many were kept. Open to signed-out users too, because
-- sign-in problems and crashes happen before there is a session; that is why it is capped by
-- batch, size, sender and total table size. Bad or extra events are skipped, never an error:
-- logging must not break an app.
create function public.log_events(p_context jsonb, p_events jsonb) returns integer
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
  v_full := pg_catalog.pg_total_relation_size('public.app_logs') > public.setting_int('log_max_table_mb') * 1048576::bigint;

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
    case when jsonb_typeof(e -> 'data') = 'object' and length((e -> 'data')::text) <= 16000 then e -> 'data'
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
revoke execute on function public.log_events(jsonb, jsonb) from public;
grant execute on function public.log_events(jsonb, jsonb) to anon, authenticated;

-- The problems list: the same failure from many people is one row with counts.
create function public.admin_log_problems(p_since timestamptz, p_app text default null)
returns table (
  fingerprint text, app text, event text, message text, level text,
  times bigint, people bigint, first_at timestamptz, last_at timestamptz, last_screen text, last_version text
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admin_only' using errcode = '42501'; end if;
  return query
    select l.fingerprint, min(l.app), min(l.event),
           (array_agg(l.message order by l.occurred_at desc))[1],
           case when bool_or(l.level = 'fatal') then 'fatal' when bool_or(l.level = 'error') then 'error' else 'warn' end,
           sum(1 + case when l.data ->> 'repeated' ~ '^[0-9]{1,6}$' then (l.data ->> 'repeated')::bigint else 0 end)::bigint,
           count(distinct coalesce(l.user_id::text, l.install_id)),
           min(l.occurred_at), max(l.occurred_at),
           (array_agg(l.screen order by l.occurred_at desc))[1],
           (array_agg(l.app_version order by l.occurred_at desc))[1]
      from public.app_logs l
     where l.level <> 'info' and l.occurred_at >= p_since and (p_app is null or l.app = p_app)
     group by l.fingerprint
     order by max(case l.level when 'fatal' then 3 when 'error' then 2 else 1 end) desc, max(l.occurred_at) desc
     limit 200;
end $$;
revoke execute on function public.admin_log_problems(timestamptz, text) from anon, public;
grant execute on function public.admin_log_problems(timestamptz, text) to authenticated;

-- Server side: a customer message that WhatsApp refused.
create function public.log_failed_message() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.app_logs (occurred_at, app, level, event, message, data)
  values (now(), 'server', 'error', 'whatsapp.failed', left(coalesce(new.error, ''), 1000),
          jsonb_build_object('order_id', new.order_id, 'template', new.template));
  return new;
end $$;
revoke execute on function public.log_failed_message() from anon, authenticated, public;
create trigger outbound_messages_log_failed
  after update of status on public.outbound_messages
  for each row when (new.status = 'failed' and old.status is distinct from 'failed')
  execute function public.log_failed_message();
