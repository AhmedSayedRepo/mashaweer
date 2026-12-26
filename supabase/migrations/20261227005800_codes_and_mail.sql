-- Sign-in codes and the mails that Mashaweer sends: who saw a code is on record, an email that receives codes
-- or orders belongs to whoever set it, names in a mail are only names, and the mails to customers have a daily limit.

create or replace function pg_temp.patch(p_function regprocedure, p_from text, p_to text) returns void
language plpgsql as $$
declare v_old text := pg_get_functiondef(p_function); v_new text := replace(v_old, p_from, p_to);
begin
  if v_new = v_old then raise exception 'nothing to change in %', p_function; end if;
  execute v_new;
end $$;

-- ------------------------------------------------------ a name in a mail
-- One line of at most 40 characters. Empty when it reads like a link or an address: the mail goes without it.
create function public.mail_name(p_name text) returns text
language sql immutable set search_path = '' as $$
  select case when x.name ~* '[/\\:@<>／：＠]|www|[a-z0-9-][.。．․]+[a-z0-9]|[[:alnum:]]{2}[.。．․][[:alnum:]]{2}' then ''
              else trim(left(x.name, 40)) end
    from (select trim(regexp_replace(translate(coalesce(p_name, ''),
            -- No-break, thin and ideographic spaces and line separators; the marks after them have no width.
            U&'\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\200B\200C\200D\200E\200F\202A\202B\202C\202D\202E\2060\2066\2067\2068\2069\FEFF',
            '                  '), '[[:space:][:cntrl:]]+', ' ', 'g')) as name) x
$$;

-- ------------------------------------------------------ the codes that wait for an admin
-- The list as before, with whose account or invitation each number is. The admin's own word for a number
-- comes before the account's.
create function public.waiting_login_codes()
returns table (phone text, code text, name text, role public.user_role, created_at timestamptz, target_id uuid)
language sql stable security definer set search_path = '' as $$
  select l.phone, l.code,
         coalesce(nullif(s.name, ''), i.name, nullif(p.full_name, ''), r.name, ''),
         coalesce(i.role, p.role), l.created_at, coalesce(p.id, i.id)
    from public.login_codes l
    left join auth.users u on ltrim(u.phone, '+') = l.phone
    left join public.profiles p on p.id = u.id
    left join public.shops s on s.owner_id = u.id
    left join public.account_invites i on i.phone = l.phone
    left join public.signup_requests r on r.phone = l.phone
   where l.created_at > now() - interval '10 minutes'
     and (u.last_sign_in_at is null or u.last_sign_in_at < l.created_at)
     and p.role is distinct from 'admin'
$$;

-- Whoever reads a code could sign in with it, so each code an admin is shown is written in the admin log,
-- once for that admin: whose it was and the end of the number, never the code.
create or replace function public.admin_login_codes() returns table (phone text, code text, name text, role public.user_role, created_at timestamptz)
language plpgsql volatile security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if not public.is_admin() then raise exception 'admin_only' using errcode = '42501'; end if;
  insert into public.admin_actions (actor_id, action, target_id, details)
  select auth.uid(), 'login_codes.view', w.target_id::text, d.details
    from public.waiting_login_codes() w
    cross join lateral (select jsonb_build_object('number', jsonb_build_array(null, right(w.phone, 3)),
                                                  'asked_at', jsonb_build_array(null, extract(epoch from w.created_at))) as details) d
   where not exists (select 1 from public.admin_actions a
                      where a.at > now() - interval '15 minutes' and a.actor_id = auth.uid()
                        and a.action = 'login_codes.view' and a.details = d.details);
  return query select w.phone, w.code, w.name, w.role, w.created_at from public.waiting_login_codes() w order by w.created_at;
end $$;

-- An action on a number that has no account yet is shown under the name of its invitation.
select pg_temp.patch('public.admin_action_log(integer)',
  'else (select coalesce(nullif(c.full_name, ''''), c.phone) from public.profiles c where c.id::text = a.target_id)',
  'else coalesce((select coalesce(nullif(c.full_name, ''''), c.phone) from public.profiles c where c.id::text = a.target_id),
                             (select i.name from public.account_invites i where i.id::text = a.target_id))');

-- ------------------------------------------------------ signing in by WhatsApp
-- As before, but the message has to be the app's own, whole (whatsAppLoginMessageAr in
-- packages/shared/src/orders.ts): its first line says what sending it does, and its last says when not to.
create or replace function public.confirm_whatsapp_login(p_phone text, p_text text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update public.whatsapp_logins l set confirmed_at = now()
   where l.phone = ltrim(coalesce(p_phone, ''), '+')
     and trim(regexp_replace(p_text, '\s+', ' ', 'g'))
         = 'أنا بدخل على تطبيق مشاوير دلوقتي. ' || l.word || ' لو حد تاني طلب منك تبعت الرسالة دي، ماتبعتهاش.'
     and l.confirmed_at is null and l.created_at > now() - interval '10 minutes';
  return found;
end $$;

-- ------------------------------------------------------ the email that receives a number's codes
-- It is the word of the admin who set it, so it goes when they stop being an admin.
alter table public.login_emails add column set_by uuid references public.profiles (id) on delete set null;
update public.login_emails e
   set set_by = (select a.actor_id from public.admin_actions a join public.profiles p on p.id::text = a.target_id
                  where a.action = 'login_emails.update' and ltrim(p.phone, '+') = e.phone
                  order by a.at desc, a.id desc limit 1)
 where e.set_by is null;

-- As before, plus: who set it is kept, the log says for which invitation when there is no account yet, and
-- the account's phones are told.
create or replace function public.admin_set_login_email(p_phone text, p_email text, p_welcome boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_phone text := public.phone_digits(p_phone);
  v_email text := lower(trim(coalesce(p_email, '')));
  v_user uuid;
  v_invite uuid;
  v_changed boolean;
begin
  if not public.is_admin() then raise exception 'admin_only' using errcode = '42501'; end if;
  select id into v_user from public.profiles where ltrim(phone, '+') = v_phone;
  select id into v_invite from public.account_invites where phone = v_phone;
  if exists (select 1 from public.profiles where id = v_user and role = 'admin') then
    raise exception 'cannot_change_admin' using errcode = 'P0001';
  end if;
  if v_invite is null
     and not exists (select 1 from public.shops where owner_id = v_user)
     and not exists (select 1 from public.couriers where id = v_user) then
    raise exception 'user_not_found' using errcode = 'P0002';
  end if;

  if v_email = '' then
    delete from public.login_emails where phone = v_phone;
    v_changed := found;
  else
    if length(v_email) > 254 or v_email !~ '^[^[:space:]@<>,;]+@[^[:space:]@<>,;]+\.[^[:space:]@<>,;]+$' then
      raise exception 'invalid_email' using errcode = 'P0001';
    end if;
    insert into public.login_emails as e (phone, email, set_by) values (v_phone, v_email, auth.uid())
    on conflict (phone) do update set email = excluded.email, set_by = excluded.set_by, updated_at = now() where e.email <> excluded.email;
    v_changed := found;
  end if;
  -- Who changed it and for whom, without the address.
  if v_changed then
    insert into public.admin_actions (actor_id, action, target_id)
    values (auth.uid(), 'login_emails.' || case when v_email = '' then 'delete' else 'update' end, coalesce(v_user, v_invite)::text);
    perform public.send_push(public.user_push_tokens(v_user),
      case when v_email = '' then 'إيميل كود الدخول اتشال' else 'إيميل كود الدخول اتغيّر' end,
      case when v_email = '' then 'كود دخولك مش هيوصل على الإيميل بعد كده.'
           else 'الإدارة حطّت إيميل بيوصله كود دخولك. لو مش إيميلك، كلّم الإدارة.' end, '{}'::jsonb);
  end if;
  if p_welcome and v_email <> '' then perform public.queue_account_mail('welcome', v_phone); end if;
end $$;

-- As before (20261227004500_super_admin.sql), plus: the emails they set go with them. The codes of those
-- numbers still reach the admins' list, and another admin can set an email again.
create or replace function public.admin_remove(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_super_admin() then raise exception 'super_admin_only' using errcode = '42501'; end if;
  if p_user = auth.uid() or exists (select 1 from public.admin_accounts where user_id = p_user and is_super) then
    raise exception 'cannot_remove_super_admin' using errcode = 'P0001';
  end if;
  update public.profiles set role = 'shop' where id = p_user and role = 'admin';
  if not found then raise exception 'user_not_found' using errcode = 'P0002'; end if;
  insert into public.admin_accounts (user_id, removed_at) values (p_user, now())
  on conflict (user_id) do update set removed_at = excluded.removed_at;
  delete from public.login_emails where set_by = p_user;
  perform public.end_admin_sessions(p_user);
end $$;

-- Those set by someone who is not an admin any more.
delete from public.login_emails e using public.profiles p where p.id = e.set_by and p.role <> 'admin';

-- As before, but the limit holds for each kind of mail, and past five in an hour a number still gets one
-- every ten minutes: nobody waits an hour because codes were asked for on their number.
create or replace function public.queue_account_mail(p_kind text, p_phone text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_url text := public.setting_text('edge_functions_url');
begin
  delete from public.account_mails where created_at < now() - interval '1 day';
  if not exists (select 1 from public.login_emails where phone = p_phone) then return; end if;
  perform pg_advisory_xact_lock(hashtext('account_mail'));
  if ((select count(*) from public.account_mails where kind = p_kind and phone = p_phone and created_at > now() - interval '1 hour') >= 5
      and exists (select 1 from public.account_mails where kind = p_kind and phone = p_phone and created_at > now() - interval '10 minutes'))
     or (select count(*) from public.account_mails where kind = p_kind and created_at > now() - interval '1 hour') >= 60 then
    return;
  end if;
  insert into public.account_mails (kind, phone) values (p_kind, p_phone) returning id into v_id;
  if v_url is not null and exists (select 1 from pg_catalog.pg_extension where extname = 'pg_net') then
    execute 'select net.http_post(url := $1, body := $2, headers := $3, timeout_milliseconds := 30000)'
      using v_url || '/account-mail', jsonb_build_object('id', v_id), '{"Content-Type": "application/json"}'::jsonb;
  end if;
end $$;

-- As before, plus: the name the admin gave comes before the account's own, and is only a name.
create or replace function public.claim_account_mail(p_id uuid)
returns table (kind text, email text, phone text, name text, role public.user_role, code text)
language plpgsql security definer set search_path = '' as $$
declare v_kind text; v_phone text;
begin
  update public.account_mails m set claimed_at = now()
   where m.id = p_id and m.claimed_at is null and m.created_at > now() - interval '10 minutes'
  returning m.kind, m.phone into v_kind, v_phone;
  if not found then return; end if;
  return query
    select v_kind, e.email, v_phone,
           public.mail_name(coalesce(nullif(s.name, ''), i.name, p.full_name, '')),
           coalesce(i.role, p.role),
           (select c.code from public.login_codes c where c.phone = v_phone and c.created_at > now() - interval '10 minutes')
      from public.login_emails e
      left join public.profiles p on ltrim(p.phone, '+') = e.phone
      left join public.shops s on s.owner_id = p.id
      left join public.account_invites i on i.phone = e.phone
     where e.phone = v_phone and p.role is distinct from 'admin';
end $$;

-- ------------------------------------------------------ the mail to a shop's customer
-- One mailbox however it is written: name+anything@ is name@. Only its SHA-256 is kept, to count by.
create function public.mailbox_hash(p_email text) returns text
language sql immutable set search_path = '' as $$
  select encode(sha256(convert_to(regexp_replace(lower(trim(p_email)), '\+[^@]*@', '@'), 'UTF8')), 'hex')
$$;
alter table public.order_mails add column mailbox text;
create index order_mails_created_idx on public.order_mails (created_at);

-- As before, plus a limit for a day: 10 mails to one address, 100 from one shop, 400 in all. The same Gmail
-- sends the sign-in codes, and it has a limit of its own.
create or replace function public.queue_pickup_mail() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_url text;
  v_mailbox text;
begin
  -- A mail that cannot be queued never stops a pickup.
  begin
    select public.mailbox_hash(k.email) into v_mailbox
      from public.order_contacts c join public.shop_customers k on k.shop_id = new.shop_id and k.phone = c.customer_phone
     where c.order_id = new.id and k.email <> '';
    if not found then return new; end if;
    -- One at a time, so that the counts hold.
    perform pg_advisory_xact_lock(hashtext('order_mail'));
    if (select count(*) from public.order_mails where created_at > now() - interval '1 day') >= 400
       or (select count(*) from public.order_mails where created_at > now() - interval '1 day' and mailbox = v_mailbox) >= 10
       or (select count(*) from public.order_mails m join public.orders o on o.id = m.order_id
            where m.created_at > now() - interval '1 day' and o.shop_id = new.shop_id) >= 100 then
      return new;
    end if;
    insert into public.order_mails (order_id, mailbox) values (new.id, v_mailbox) on conflict (order_id) do nothing returning id into v_id;
    v_url := public.setting_text('edge_functions_url');
    if v_id is not null and v_url is not null and exists (select 1 from pg_catalog.pg_extension where extname = 'pg_net') then
      execute 'select net.http_post(url := $1, body := $2, headers := $3, timeout_milliseconds := 30000)'
        using v_url || '/order-mail', jsonb_build_object('id', v_id), '{"Content-Type": "application/json"}'::jsonb;
    end if;
  exception when others then
    raise warning 'pickup mail not queued: %', sqlstate;
  end;
  return new;
end $$;

-- As before, plus: names are only names, and it goes only to the address that was counted.
create or replace function public.claim_order_mail(p_id uuid)
returns table (email text, customer_name text, shop_name text, courier_name text, code text, track_token text)
language plpgsql security definer set search_path = '' as $$
declare v_order uuid; v_mailbox text;
begin
  update public.order_mails m set claimed_at = now()
   where m.id = p_id and m.claimed_at is null and m.created_at > now() - interval '10 minutes'
  returning m.order_id, m.mailbox into v_order, v_mailbox;
  if not found then return; end if;
  return query
    select k.email, coalesce(nullif(public.mail_name(c.customer_name), ''), public.mail_name(k.name)),
           -- The mail reads "your order from ...".
           coalesce(nullif(public.mail_name(s.name), ''), 'المحل'),
           split_part(public.mail_name(p.full_name), ' ', 1),
           public.shown_delivery_code(o.id, o.status), o.track_token
      from public.orders o
      join public.shops s on s.id = o.shop_id
      join public.order_contacts c on c.order_id = o.id
      join public.shop_customers k on k.shop_id = o.shop_id and k.phone = c.customer_phone
      left join public.profiles p on p.id = o.courier_id
     where o.id = v_order and o.status = 'picked_up' and k.email <> ''
       and (v_mailbox is null or public.mailbox_hash(k.email) = v_mailbox);
end $$;

-- A customer's email receives the delivery code and the tracking link, so it is kept who in the shop wrote
-- it. When an employee leaves, the ones they wrote go, and the shop writes them again with the next order.
alter table public.shop_customers add column email_set_by uuid references public.profiles (id) on delete set null;

create function public.note_customer_email() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' or new.email is distinct from old.email then
    new.email_set_by := case when new.email <> '' then auth.uid() end;
  end if;
  return new;
end $$;
create trigger shop_customers_email_by before insert or update of email on public.shop_customers
  for each row execute function public.note_customer_email();

create function public.drop_staff_emails() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.shop_customers set email = '' where shop_id = old.shop_id and email_set_by = old.user_id and email <> '';
  return null;
end $$;
create trigger shop_staff_drop_emails after delete on public.shop_staff
  for each row when (old.user_id is not null) execute function public.drop_staff_emails();

-- ------------------------------------------------------ privileges
revoke execute on function public.mail_name(text), public.waiting_login_codes(), public.mailbox_hash(text),
  public.note_customer_email(), public.drop_staff_emails()
from anon, authenticated, public;
