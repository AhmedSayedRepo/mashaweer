begin;
select plan(38);
select tests.seed_world();

create function tests.jpg() returns text language sql as $$ select encode('\xffd8ffe000104a464946'::bytea, 'base64') $$;
create function tests.read_id(p_shop text) returns uuid language sql security definer as $$
  select id from public.receipt_reads where shop_id = tests.id(p_shop) order by created_at desc limit 1 $$;
create function tests.read_row(p_shop text) returns text language sql security definer as $$
  select state || '|' || (photo is null) || '|' || coalesce(words, '-') from public.receipt_reads where id = tests.read_id(p_shop) $$;
grant execute on all functions in schema tests to public;
insert into public.receipt_readers (key_hash) values (encode(sha256('the key'), 'hex'));

-- ---------------------------------------------- nothing is reading
select tests.login_as(tests.id('shop_owner'));
select is(public.receipt_reader_ready(), false, 'no reader has shown up yet');
select throws_ok($$ select public.read_receipt(tests.jpg()) $$, 'P0001', 'receipt_reader_off', 'so no photo is taken');
select tests.logout();

-- ---------------------------------------------- who may read
set local role anon;
select throws_ok($$ select * from public.take_receipt('wrong') $$, '42501', 'not_a_reader', 'a wrong key gets nothing');
select throws_ok($$ select * from public.take_receipt(null) $$, '42501', 'not_a_reader', 'nor does no key');
select is((select count(*)::int from public.take_receipt('the key')), 0, 'the reader asks, and nothing waits');
select throws_ok($$ select public.finish_receipt('wrong', gen_random_uuid(), 'x') $$, '42501', 'not_a_reader', 'a wrong key writes nothing');
select throws_ok($$ select public.is_receipt_reader('the key') $$, '42501', null, 'keys cannot be tried');
select throws_ok($$ select public.read_receipt(tests.jpg()) $$, '42501', null, 'a stranger sends no photo');
select throws_ok($$ select * from public.receipt_readers $$, '42501', null, 'the keys are hidden');
reset role;

-- ---------------------------------------------- sending
select tests.login_as(tests.id('c1'));
select throws_ok($$ select public.read_receipt(tests.jpg()) $$, '42501', 'not_a_shop_account', 'a courier cannot send one');
select throws_ok($$ select * from public.take_receipt('the key') $$, '42501', null, 'an account is not a reader');
select tests.logout();
select tests.login_as(tests.id('shop_owner'));
select is(public.receipt_reader_ready(), true, 'the reader is there now');
select throws_ok($$ select public.read_receipt(encode('hello world', 'base64')) $$, 'P0001', 'invalid_photo', 'only a photo');
select throws_ok($$ select public.read_receipt('***') $$, 'P0001', 'invalid_photo', 'only base64');
select throws_ok($$ select public.read_receipt(null) $$, 'P0001', 'invalid_photo', 'not nothing');
select throws_ok($$ select public.read_receipt(repeat('A', 11000001)) $$, 'P0001', 'photo_too_big', 'not too big');
select lives_ok($$ select public.read_receipt(tests.jpg()) $$, 'the shop sends one');
select is((select state || '|' || coalesce(words, '-') from public.receipt_read(tests.read_id('shop'))), 'waiting|-', 'and it waits');
select throws_ok($$ select * from public.receipt_reads $$, '42501', null, 'the table is closed');
select tests.logout();
select tests.login_as(tests.id('shop2_owner'));
select is((select count(*)::int from public.receipt_read(tests.read_id('shop'))), 0, 'another shop cannot see it');
select tests.logout();

-- ---------------------------------------------- reading
set local role anon;
select is((select photo from public.take_receipt('the key')), tests.jpg(), 'the reader gets the photo as it was');
select is((select count(*)::int from public.take_receipt('the key')), 0, 'once');
select throws_ok($$ select public.note_receipt('wrong', gen_random_uuid(), 'x') $$, '42501', 'not_a_reader', 'a wrong key notes nothing');
select lives_ok($$ select public.note_receipt('the key', tests.read_id('shop'), 'الصافي 90.00') $$, 'the mobile and the sum come first');
reset role;
select tests.login_as(tests.id('shop_owner'));
select is((select state || '|' || first_words || '|' || coalesce(words, '-') from public.receipt_read(tests.read_id('shop'))), 'reading|الصافي 90.00|-', 'the shop has them while the rest is read');
select throws_ok($$ select public.note_receipt('the key', tests.read_id('shop'), 'x') $$, '42501', null, 'an account notes nothing');
select tests.logout();
set local role anon;
select lives_ok($$ select public.finish_receipt('the key', tests.read_id('shop'), 'العنوان: شارع 9') $$, 'it brings the text');
select lives_ok($$ select public.finish_receipt('the key', tests.read_id('shop'), 'something else') $$, 'a second answer does nothing');
reset role;
select is(tests.read_row('shop'), 'done|true|العنوان: شارع 9', 'the photo is gone');
select tests.login_as(tests.id('shop_owner'));
select is((select words from public.receipt_read(tests.read_id('shop'))), 'العنوان: شارع 9', 'the shop gets the text');
select tests.logout();

-- ---------------------------------------------- a reader that stops half way
delete from public.receipt_reads;
insert into public.receipt_reads (shop_id, photo, state, tries, taken_at) values (tests.id('shop'), '\xffd8ff', 'reading', 1, now() - interval '4 minutes');
select is((select count(*)::int from public.take_receipt('the key')), 1, 'the photo is given out again');
update public.receipt_reads set taken_at = now() - interval '4 minutes';
select is((select count(*)::int from public.take_receipt('the key')), 0, 'but not for ever');
select is(tests.read_row('shop'), 'failed|true|-', 'then it has failed');

-- ---------------------------------------------- limits
delete from public.receipt_reads;
insert into public.receipt_reads (shop_id, photo) select tests.id('shop'), '\xffd8ff' from generate_series(1, 3);
select tests.login_as(tests.id('shop_owner'));
select throws_ok($$ select public.read_receipt(tests.jpg()) $$, 'P0001', 'too_many_receipts', 'three waiting at most');
select tests.logout();
update public.receipt_reads set created_at = now() - interval '16 minutes';
select is((select count(*)::int from public.take_receipt('the key')), 0, 'an old photo is not read');
select tests.login_as(tests.id('shop_owner'));
select lives_ok($$ select public.read_receipt(tests.jpg()) $$, 'and does not hold up a new one');
select tests.logout();
select is((select count(*)::int from public.receipt_reads), 1, 'the old ones are deleted');
update public.shops set status = 'suspended' where id = tests.id('shop');
select tests.login_as(tests.id('shop_owner'));
select throws_ok($$ select public.read_receipt(tests.jpg()) $$, 'P0001', 'shop_not_active', 'a suspended shop cannot');
select tests.logout();

select * from finish();
rollback;
