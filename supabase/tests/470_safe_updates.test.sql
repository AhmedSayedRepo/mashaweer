-- On Supabase the API's role loads safeupdate: an UPDATE or DELETE without WHERE fails, also inside a
-- security definer function. The local database does not, so the functions' own text is checked here.
begin;
select plan(1);

select is_empty($$
  select p.proname || ': ' || btrim(regexp_replace(s.stmt, '\s+', ' ', 'g'))
    from pg_proc p
    cross join lateral regexp_split_to_table(regexp_replace(p.prosrc, '--[^\n]*', '', 'g'), ';') s(stmt)
   where p.pronamespace = 'public'::regnamespace
     and p.prolang in (select oid from pg_language where lanname in ('plpgsql', 'sql'))
     and (s.stmt ~* '\mupdate\s+(public\.)?\w+(\s+\w+)?\s+set\M' or s.stmt ~* '\mdelete\s+from\M')
     and s.stmt !~* '\mwhere\M'
$$, 'no function updates or deletes without WHERE');

select * from finish();
rollback;
