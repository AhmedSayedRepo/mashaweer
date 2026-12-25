// The super admin adds another admin: POST {email, name, password} with their own session. The new
// admin is mailed their sign-in when a sender is saved in the settings; `mail` in the answer says how
// that went, and the account is made either way. POST {action: 'test_mail'} mails the super admin.
//
// Making a sign-in needs the service key, so it happens here and not in the apps. Every check is the
// database's: the caller's own token asks is_super_admin, admin_check_email and admin_grant
// (20261227004500_super_admin.sql), and the service key only creates or re-keys the one account those
// allowed. Deployed with verify_jwt off: a token that isn't the super admin's gets nothing.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { send } from './send.ts';
import { signInMail, testMail } from './template.ts';

const PANEL = Deno.env.get('ADMIN_URL') ?? 'https://mashaweer-admin.vercel.app';

// The admin app also runs in a browser (the end-to-end tests).
const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, x-client-info, apikey, content-type',
  'access-control-allow-methods': 'POST, OPTIONS',
};

/** A refusal the apps can put in words is a 200 with `error`; see errorMessageAr. */
const answer = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'content-type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
  if (req.method !== 'POST') return answer({ error: 'method_not_allowed' }, 405);
  const url = Deno.env.get('SUPABASE_URL')!;
  const options = { auth: { persistSession: false, autoRefreshToken: false } };
  const me = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
    ...options,
    global: { headers: { Authorization: req.headers.get('authorization') ?? '' } },
  });
  const { data: allowed } = await me.rpc('is_super_admin');
  if (allowed !== true) return answer({ error: 'super_admin_only' }, 403);

  const body = await req.json().catch(() => null);
  const db = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, options);

  // To the caller's own address only, so this cannot be used to mail anyone else.
  if (body?.action === 'test_mail') {
    const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
    const { data: caller } = await me.auth.getUser(token);
    if (!caller.user?.email) return answer({ error: 'server' });
    return answer({ mail: await send(db, caller.user.email, testMail({ email: caller.user.email, panel: PANEL })) });
  }

  const email = String(body?.email ?? '').trim().toLowerCase();
  const name = String(body?.name ?? '').trim();
  const password = String(body?.password ?? '');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || name.length < 1 || name.length > 80 || password.length < 8 || password.length > 72) {
    return answer({ error: 'invalid_admin' });
  }

  const { data: former, error: checkError } = await me.rpc('admin_check_email', { p_email: email });
  if (checkError) return answer({ error: checkError.message });

  const { data, error } = former
    ? await db.auth.admin.updateUserById(former, { password })
    : await db.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: name } });
  if (error) {
    console.error(error.code ?? error.message);
    return answer({ error: error.code === 'weak_password' ? 'weak_password' : error.code === 'email_exists' ? 'email_in_use' : 'server' });
  }

  const { error: grantError } = await me.rpc('admin_grant', { p_user: data.user.id, p_name: name });
  if (grantError) {
    // A sign-in that did not become an admin must not be left behind.
    if (!former) await db.auth.admin.deleteUser(data.user.id);
    return answer({ error: grantError.message });
  }
  const mail = await send(db, email, signInMail({ name, email, password, panel: PANEL }));
  return answer({ id: data.user.id, mail });
});
