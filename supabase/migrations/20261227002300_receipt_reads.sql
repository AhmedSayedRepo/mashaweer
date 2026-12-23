-- The shop photographs a receipt and the customer's address is written in the order for them.
-- A program on our own server (server/receipt-reader) reads the photo: it asks for the next one here
-- and brings the text back, so that server opens no door to the internet.
-- A receipt shows a name, a number and an address: the photo is dropped once read, the text within minutes.

-- The programs that may take photos. Each makes its own key and only the key's SHA-256 is kept here.
create table public.receipt_readers (
  key_hash text primary key check (key_hash ~ '^[0-9a-f]{64}$'),
  seen_at timestamptz
);
revoke all on public.receipt_readers from anon, authenticated;
alter table public.receipt_readers enable row level security;

create table public.receipt_reads (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops (id) on delete cascade,
  photo bytea,
  words text,
  state text not null default 'waiting' check (state in ('waiting', 'reading', 'done', 'failed')),
  tries smallint not null default 0,
  taken_at timestamptz,
  created_at timestamptz not null default now()
);
create index receipt_reads_shop_idx on public.receipt_reads (shop_id, created_at);
create index receipt_reads_created_idx on public.receipt_reads (created_at);
-- Nobody reads the table itself; receipt_read gives a shop its own.
revoke all on public.receipt_reads from anon, authenticated;
alter table public.receipt_reads enable row level security;

-- ------------------------------------------------------ the shop
-- The apps show the button only while a reader is running.
create function public.receipt_reader_ready() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.receipt_readers where seen_at > now() - interval '3 minutes')
$$;

-- p_photo is base64: it comes in a JSON body.
create function public.read_receipt(p_photo text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_shop public.shops;
  v_photo bytea;
  v_id uuid;
begin
  -- Locked so that the count below holds.
  select * into v_shop from public.shops s where s.id = public.my_shop_id() for update;
  if not found then raise exception 'not_a_shop_account' using errcode = '42501'; end if;
  if v_shop.status <> 'active' then raise exception 'shop_not_active' using errcode = 'P0001'; end if;
  if not public.receipt_reader_ready() then raise exception 'receipt_reader_off' using errcode = 'P0001'; end if;
  if length(coalesce(p_photo, '')) > 11000000 then raise exception 'photo_too_big' using errcode = 'P0001'; end if;
  begin
    v_photo := decode(p_photo, 'base64');
  exception when others then v_photo := null;
  end;
  -- JPEG, PNG or WebP.
  if v_photo is null or not (substr(v_photo, 1, 3) = '\xffd8ff' or substr(v_photo, 1, 4) = '\x89504e47'
     or (substr(v_photo, 1, 4) = '\x52494646' and substr(v_photo, 9, 4) = '\x57454250')) then
    raise exception 'invalid_photo' using errcode = 'P0001';
  end if;

  delete from public.receipt_reads where created_at < now() - interval '15 minutes';
  -- One is read at a time, for all the shops.
  if (select count(*) from public.receipt_reads r where r.shop_id = v_shop.id and r.state in ('waiting', 'reading')) >= 3
     or (select count(*) from public.receipt_reads r where r.shop_id = v_shop.id) >= 20 then
    raise exception 'too_many_receipts' using errcode = 'P0001';
  end if;
  insert into public.receipt_reads (shop_id, photo) values (v_shop.id, v_photo) returning id into v_id;
  return v_id;
end $$;

-- No row: it isn't this shop's, or it is too old.
create function public.receipt_read(p_id uuid) returns table (state text, words text)
language sql stable security definer set search_path = '' as $$
  select r.state, r.words from public.receipt_reads r where r.id = p_id and r.shop_id = public.my_shop_id()
$$;

-- ------------------------------------------------------ the reader
create function public.is_receipt_reader(p_key text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.receipt_readers where key_hash = encode(sha256(convert_to(p_key, 'UTF8')), 'hex'))
$$;

-- The next photo, or no row. A photo whose reader stopped half way is given out once more.
create function public.take_receipt(p_key text) returns table (id uuid, photo text)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if not coalesce(public.is_receipt_reader(p_key), false) then raise exception 'not_a_reader' using errcode = '42501'; end if;
  -- Asked every few seconds: written down only now and then.
  update public.receipt_readers set seen_at = now()
   where key_hash = encode(sha256(convert_to(p_key, 'UTF8')), 'hex') and (seen_at is null or seen_at < now() - interval '30 seconds');
  update public.receipt_reads r set state = 'failed', photo = null
   where r.state = 'reading' and r.tries >= 2 and r.taken_at < now() - interval '3 minutes';
  return query
    update public.receipt_reads r set state = 'reading', tries = r.tries + 1, taken_at = now()
     where r.id = (select w.id from public.receipt_reads w
                    where w.created_at > now() - interval '15 minutes'
                      and (w.state = 'waiting' or (w.state = 'reading' and w.taken_at < now() - interval '3 minutes'))
                    order by w.created_at limit 1 for update skip locked)
    returning r.id, translate(encode(r.photo, 'base64'), E'\n', '');
end $$;

-- p_words is null when the photo couldn't be read.
create function public.finish_receipt(p_key text, p_id uuid, p_words text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not coalesce(public.is_receipt_reader(p_key), false) then raise exception 'not_a_reader' using errcode = '42501'; end if;
  update public.receipt_reads
     set state = case when p_words is null then 'failed' else 'done' end, words = left(p_words, 8000), photo = null
   where id = p_id and state = 'reading';
end $$;

-- ------------------------------------------------------ forgetting
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    execute $c$ select cron.schedule('clean-receipt-reads', '*/5 * * * *', 'delete from public.receipt_reads where created_at < now() - interval ''15 minutes''') $c$;
  end if;
end $$;

-- ------------------------------------------------------ privileges
revoke execute on function public.receipt_reader_ready(), public.read_receipt(text), public.receipt_read(uuid),
  public.is_receipt_reader(text), public.take_receipt(text), public.finish_receipt(text, uuid, text) from anon, authenticated, public;
grant execute on function public.receipt_reader_ready(), public.read_receipt(text), public.receipt_read(uuid) to authenticated;
-- The reader has no account: its key is what lets it in.
grant execute on function public.take_receipt(text), public.finish_receipt(text, uuid, text) to anon;
