begin;
select plan(7);
select tests.seed_world();

select tests.login_as(tests.id('shop_owner'));
select throws_ok(format($$ insert into storage.objects (bucket_id, name) values ('courier-docs', '%s/x.jpg') $$, tests.id('shop_owner')),
  '42501', null, 'a shop owner cannot upload into the courier documents bucket');
select tests.logout();

select tests.login_as(tests.id('c1'));
select lives_ok(format($$ insert into storage.objects (bucket_id, name) values ('courier-docs', '%s/license.jpg') $$, tests.id('c1')),
  'a courier still can');
select throws_ok($$ select public.update_my_location(31.1, 95) $$, '22023', 'invalid_location', 'latitude out of range is refused');
select throws_ok($$ select public.update_my_location('NaN'::double precision, 30) $$, '22023', 'invalid_location', 'NaN is refused');
select lives_ok($$ select public.update_my_location(31.1, 29.98) $$, 'a real position is saved');
select tests.logout();

select is((select file_size_limit from storage.buckets where id = 'courier-docs'), 5242880::bigint, 'photos are capped at 5 MB');
select ok((select 'image/jpeg' = any (allowed_mime_types) and not 'application/pdf' = any (allowed_mime_types)
             from storage.buckets where id = 'courier-docs'), 'only image types are accepted');

select * from finish();
rollback;
