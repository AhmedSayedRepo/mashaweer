-- The receipt reader has the mobile and the sum long before its model has read the rest, so it brings
-- them first: the shop's form starts filling while the name and address are still being read.

alter table public.receipt_reads add column first_words text;

-- Another column in what it returns: an app from before this ignores it.
drop function public.receipt_read(uuid);
create function public.receipt_read(p_id uuid) returns table (state text, words text, first_words text)
language sql stable security definer set search_path = '' as $$
  select r.state, r.words, r.first_words from public.receipt_reads r where r.id = p_id and r.shop_id = public.my_shop_id()
$$;

-- What is known while the photo is still being read.
create function public.note_receipt(p_key text, p_id uuid, p_words text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not coalesce(public.is_receipt_reader(p_key), false) then raise exception 'not_a_reader' using errcode = '42501'; end if;
  update public.receipt_reads set first_words = left(p_words, 8000) where id = p_id and state = 'reading';
end $$;

revoke execute on function public.receipt_read(uuid), public.note_receipt(text, uuid, text) from anon, authenticated, public;
grant execute on function public.receipt_read(uuid) to authenticated;
grant execute on function public.note_receipt(text, uuid, text) to anon;
