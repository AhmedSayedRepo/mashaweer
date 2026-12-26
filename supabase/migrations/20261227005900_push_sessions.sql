-- A phone gets an account's notifications for as long as it is signed in to it. Its token is kept with the
-- sign-in that registered it, so signing out everywhere, a new password or a new number stops it, also when
-- the phone itself was off. Each phone is sent to on its own, so one that can't be reached holds up no other.

alter table public.push_tokens add column session_id uuid;

-- The newest five phones of an account are kept.
create or replace function public.register_push_token(p_token text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_session uuid := nullif(auth.jwt() ->> 'session_id', '')::uuid;
begin
  if auth.uid() is null then
    raise exception 'not_signed_in' using errcode = '42501';
  end if;
  if p_token is null or length(p_token) > 200 or p_token !~ '^Expo(nent)?PushToken\[[^\]]+\]$' then
    raise exception 'invalid_push_token' using errcode = '22023';
  end if;
  insert into public.push_tokens (token, user_id, session_id) values (p_token, auth.uid(), v_session)
  on conflict (token) do update set user_id = excluded.user_id, session_id = excluded.session_id, updated_at = now();
  delete from public.push_tokens t
   where t.user_id = auth.uid() and t.token <> p_token
     and (t.token not in (select k.token from public.push_tokens k where k.user_id = auth.uid()
                           order by k.token = p_token desc, k.updated_at desc, k.token limit 5)
          or (t.session_id is not null and not exists (select 1 from auth.sessions s where s.id = t.session_id)));
end $$;

-- Those of the given tokens whose phone is still signed in. A token from before its sign-in was kept counts
-- while its account is signed in anywhere; it gets its own the next time the app opens.
create function public.live_push_tokens(p_tokens text[]) returns text[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(t.token order by t.token), '{}')
    from public.push_tokens t
   where t.token = any (p_tokens)
     and exists (select 1 from auth.sessions s
                  where s.user_id = t.user_id and (t.session_id is null or s.id = t.session_id))
$$;
revoke execute on function public.live_push_tokens(text[]) from anon, authenticated, public;

-- As before (20261227005200_notification_layout.sql), but one request for each phone: the push service
-- refuses a whole request when one token in it is wrong, belongs to another app, or is past the hundredth.
create or replace function public.send_push(p_tokens text[], p_title text, p_body text, p_data jsonb)
returns void
language plpgsql security definer set search_path = '' as $$
declare v_token text;
begin
  if coalesce(array_length(p_tokens, 1), 0) = 0 then return; end if;
  if not exists (select 1 from pg_catalog.pg_extension where extname = 'pg_net') then return; end if;
  foreach v_token in array public.live_push_tokens(p_tokens) loop
    execute 'select net.http_post(url := $1, body := $2, headers := $3)'
      using 'https://exp.host/--/api/v2/push/send',
            jsonb_build_array(jsonb_build_object(
              'to', v_token, 'title', chr(8207) || p_title, 'body', chr(8207) || p_body, 'data', p_data,
              'sound', 'default', 'priority', 'high', 'channelId', 'orders')
              -- A "ttl" in the data is how long the push is worth delivering, in seconds.
              || case when jsonb_typeof(p_data -> 'ttl') = 'number'
                      then jsonb_build_object('ttl', p_data -> 'ttl') else '{}'::jsonb end),
            '{"Content-Type": "application/json", "Accept": "application/json"}'::jsonb;
  end loop;
exception when others then
  raise warning 'send_push failed: %', sqlerrm;
end $$;
