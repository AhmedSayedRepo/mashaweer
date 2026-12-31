begin;
select no_plan();
select tests.seed_world();

set local role anon;
select throws_ok($$ select public.request_signup('courier', 'علي', '+201000000041') $$, 'P0001', 'signup_papers_required', 'a courier asks with their papers');
select throws_ok($$ select public.request_courier_signup('علي', '+201000000041', 'س ن 12', '11111111-1111-4111-8111-111111111111') $$,
  'P0001', 'signup_papers_required', 'the photo has to be there');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('courier-docs', 'other/national_id.jpg') $$, '42501', null, 'only under signup/');
select lives_ok($$ insert into storage.objects (bucket_id, name) values ('courier-docs', 'signup/11111111-1111-4111-8111-111111111111/national_id.jpg') $$, 'the ID goes up');
select is((select count(*)::int from storage.objects where bucket_id = 'courier-docs'), 0, 'and nobody outside reads it');
select throws_ok($$ select public.request_courier_signup('علي', '+201000000041', '  ', '11111111-1111-4111-8111-111111111111') $$,
  'P0001', 'invalid_signup', 'the motorcycle number is needed');
select lives_ok($$ select public.request_courier_signup('علي', '+201000000041', 'س ن 12', '11111111-1111-4111-8111-111111111111') $$, 'asked, without a licence');
reset role;

select tests.login_as(tests.id('admin'));
select results_eq('select plate_number, national_id_path, license_path from public.signup_requests',
  $$ values ('س ن 12', 'signup/11111111-1111-4111-8111-111111111111/national_id.jpg', null::text) $$, 'the admin sees it');
select is(public.admin_add_account('courier', '+201000000041', 'علي', tests.id('zone')), null, 'accepted');
select tests.logout();
select tests.create_user('+201000000041', 'courier') as u \gset
select results_eq(format('select plate_number, national_id_path from public.couriers where id = %L', :'u'),
  $$ values ('س ن 12', 'signup/11111111-1111-4111-8111-111111111111/national_id.jpg') $$, 'the papers are on the courier');

update storage.objects set created_at = now() - interval '2 days' where name like 'signup/%';
insert into storage.objects (bucket_id, name, created_at) values ('courier-docs', 'signup/22222222-2222-4222-8222-222222222222/national_id.jpg', now() - interval '2 days');
select results_eq('select public.expired_signup_papers()', $$ values ('signup/22222222-2222-4222-8222-222222222222/national_id.jpg') $$, 'only the ones nobody has are swept');

select * from finish();
rollback;
