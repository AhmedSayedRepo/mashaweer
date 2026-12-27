begin;
select plan(13);
select tests.seed_world();

create function pg_temp.ask(p_user uuid, p_type text default 'recovery') returns jsonb language sql as $$
  select public.send_auth_mail(jsonb_build_object(
    'user', jsonb_build_object('id', p_user, 'email', 'a@example.test'),
    'email_data', jsonb_build_object('email_action_type', p_type, 'token_hash', 'pkce_abc123', 'redirect_to', 'https://panel.example.test/auth/confirm')))
$$;

select tests.login_as(tests.id('admin'));
select throws_ok('select * from public.reset_mails', '42501', null, 'the queue is closed');
select throws_ok($$ select public.send_auth_mail('{}') $$, '42501', null, 'nobody queues from outside');
select throws_ok($$ select * from public.claim_reset_mail(gen_random_uuid()) $$, '42501', null, 'or reads what is queued');
select tests.logout();

select is(pg_temp.ask(tests.id('shop_owner')), '{}'::jsonb, 'a shop gets the same answer');
select is(pg_temp.ask(tests.id('admin'), 'magiclink'), '{}'::jsonb, 'so does another kind of mail');
select is((select count(*)::int from public.reset_mails), 0, 'and nothing is queued for either');
select is(public.send_auth_mail('{"user": {"id": "not-an-id", "email": "a@example.test"}, "email_data": {"email_action_type": "recovery", "token_hash": "x"}}'), '{}'::jsonb, 'never an error');

select is(pg_temp.ask(tests.id('admin')), '{}'::jsonb, 'an admin who forgot');
select results_eq($$ select email, token_hash, redirect_to from public.claim_reset_mail((select id from public.reset_mails)) $$,
  $$ values ('a@example.test', 'pkce_abc123', 'https://panel.example.test/auth/confirm') $$, 'is read once');
select is((select token_hash from public.reset_mails), '', 'and the token is not kept');
select is_empty($$ select * from public.claim_reset_mail((select id from public.reset_mails)) $$, 'not twice');

select pg_temp.ask(tests.id('admin')) from generate_series(1, 6);
select is((select count(*)::int from public.reset_mails), 3, 'at most three at once');
update public.reset_mails set created_at = now() - interval '11 minutes';
select pg_temp.ask(tests.id('admin'));
select is((select count(*)::int from public.reset_mails), 4, 'and one more ten minutes later');

select * from finish();
rollback;
