begin;
select plan(9);
select tests.seed_world();

select tests.login_as(tests.id('c1'));
select lives_ok(format($$ insert into storage.objects (bucket_id, name) values ('courier-docs', '%s/national_id.jpg') $$, tests.id('c1')),
  'courier uploads into their own folder');
select throws_ok(format($$ insert into storage.objects (bucket_id, name) values ('courier-docs', '%s/national_id.jpg') $$, tests.id('c2')),
  '42501', null, 'but not into another courier''s folder');
select lives_ok(format($$ select public.set_my_courier_doc('national_id', '%s/national_id.jpg') $$, tests.id('c1')),
  'courier saves the photo on their record');
select is((select national_id_path from public.couriers where id = tests.id('c1')), tests.id('c1') || '/national_id.jpg',
  'path saved');
select throws_ok(format($$ select public.set_my_courier_doc('license', '%s/license.jpg') $$, tests.id('c2')),
  'P0001', 'invalid_document', 'cannot point at another courier''s file');
select throws_ok(format($$ select public.set_my_courier_doc('selfie', '%s/x.jpg') $$, tests.id('c1')),
  'P0001', 'invalid_document', 'only ID and licence');
select tests.logout();

select tests.login_as(tests.id('c2'));
select is((select count(*)::int from storage.objects where bucket_id = 'courier-docs'), 0, 'another courier cannot see the photo');
select tests.logout();

select tests.login_as(tests.id('admin'));
select is((select count(*)::int from storage.objects where bucket_id = 'courier-docs'), 1, 'admin can see it');
select tests.logout();

select tests.login_as(tests.id('shop_owner'));
select throws_ok($$ select public.set_my_courier_doc('license', 'x/license.jpg') $$, 'P0001', 'invalid_document',
  'a shop has no courier documents');
select tests.logout();

select * from finish();
rollback;
