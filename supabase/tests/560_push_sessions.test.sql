begin;
select plan(15);
select tests.seed_world();
create temp table s (name text primary key, id uuid);
grant all on s to public;
create function tests.sign_in(p_name text, p_user text) returns void language plpgsql security definer as $$
declare v_id uuid;
begin
  insert into auth.sessions (user_id) values (tests.id(p_user)) returning id into v_id;
  insert into pg_temp.s values (p_name, v_id);
end $$;
-- Signed in on one phone: what the token of that sign-in says.
create function tests.on_phone(p_name text, p_user text) returns void language plpgsql as $$
begin
  perform tests.logout();
  perform set_config('request.jwt.claims', json_build_object('session_id', (select id from pg_temp.s where name = p_name))::text, true);
  perform tests.login_as(tests.id(p_user));
end $$;
create function tests.live(p_user text) returns text[] language sql stable security definer as $$
  select public.live_push_tokens(public.user_push_tokens(tests.id(p_user))) $$;
create function tests.token(n text) returns text language sql immutable as $$ select 'ExponentPushToken[' || n || ']' $$;

select tests.sign_in('home', 'c1');
select tests.sign_in('lost', 'c1');
select tests.on_phone('home', 'c1');
select lives_ok($$ select public.register_push_token(tests.token('home')) $$, 'a phone registers');
select tests.on_phone('lost', 'c1');
select lives_ok($$ select public.register_push_token(tests.token('lost')) $$, 'and another');
select tests.logout();
select is((select session_id from public.push_tokens where token = tests.token('lost')), (select id from s where name = 'lost'), 'each with its own sign-in');
select is(tests.live('c1'), array[tests.token('home'), tests.token('lost')], 'both hear');

-- Signed out from the other phone.
delete from auth.sessions where id = (select id from s where name = 'lost');
select is(tests.live('c1'), array[tests.token('home')], 'a sign-in that ended hears nothing');
select tests.on_phone('home', 'c1');
select public.register_push_token(tests.token('home'));
select tests.logout();
select is((select count(*)::int from public.push_tokens where user_id = tests.id('c1')), 1, 'and its token goes when the account registers next');

-- A token from before this.
insert into public.push_tokens (token, user_id) values (tests.token('before'), tests.id('c1')), (tests.token('gone'), tests.id('c2'));
select is(tests.live('c1'), array[tests.token('before'), tests.token('home')], 'an older token counts while its account is signed in');
select is(tests.live('c2'), '{}'::text[], 'and not when it is signed in nowhere');
delete from auth.sessions where user_id = tests.id('c1');
select is(tests.live('c1'), '{}'::text[], 'signing out everywhere stops them all');

-- Five phones.
select tests.sign_in('again', 'c1');
delete from public.push_tokens where user_id = tests.id('c1');
insert into public.push_tokens (token, user_id, updated_at) select tests.token('p' || n), tests.id('c1'), now() - make_interval(days => 10 - n) from generate_series(1, 6) n;
select tests.on_phone('again', 'c1');
select public.register_push_token(tests.token('p1'));
select tests.logout();
select set_eq(format('select token from public.push_tokens where user_id = %L', tests.id('c1')),
  array[tests.token('p1'), tests.token('p6'), tests.token('p5'), tests.token('p4'), tests.token('p3')], 'the newest five are kept, with the one that registers');
select tests.on_phone('again', 'c1');
select throws_ok($$ select public.register_push_token('ExponentPushToken[' || repeat('x', 300) || ']') $$, '22023', 'invalid_push_token', 'a token has a length');
select tests.logout();

-- A phone that another account signs in on.
select tests.sign_in('c2', 'c2');
select tests.on_phone('c2', 'c2');
select public.register_push_token(tests.token('p1'));
select tests.logout();
select ok(tests.token('p1') = any (tests.live('c2')), 'the phone goes with whoever is signed in on it');
select ok(not (tests.token('p1') = any (tests.live('c1'))), 'and leaves the account before');
select is(public.live_push_tokens(array['nobody''s']), '{}'::text[], 'an unknown token is not sent to');
select ok(not has_function_privilege('authenticated', 'public.live_push_tokens(text[])', 'execute'), 'the helper is internal');

select set_config('request.jwt.claims', '', true);
select * from finish();
rollback;
