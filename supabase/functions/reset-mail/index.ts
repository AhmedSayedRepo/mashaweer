// Mails an admin who forgot their password the link that sets a new one. Called by the database (pg_net)
// when Auth asks for that mail (send_auth_mail). The id is all it takes: the address and the link's token
// come from the database, a queued row is read once, and a made-up id does nothing. The link is Auth's
// own: it works once, expires, and opens only in the browser that asked. Deployed with verify_jwt off.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { send } from '../admin-users/send.ts';
import { resetMail } from '../admin-users/template.ts';

type Queued = { email: string; name: string; token_hash: string; redirect_to: string };

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('method not allowed', { status: 405 });
  let id: unknown;
  try {
    ({ id } = await req.json());
  } catch {
    return new Response('bad request', { status: 400 });
  }
  if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/i.test(id)) return new Response('bad request', { status: 400 });

  const url = Deno.env.get('SUPABASE_URL')!;
  const db = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const { data, error } = await db.rpc('claim_reset_mail', { p_id: id });
  if (error) {
    console.error('claim_reset_mail', error.code ?? error.message);
    return new Response('failed', { status: 500 });
  }
  const m = (data as Queued[] | null)?.[0];
  if (!m) return new Response('nothing to send');
  // Where the browser goes afterwards is checked by Auth against its own list of addresses.
  const link = `${url}/auth/v1/verify?${new URLSearchParams({ token: m.token_hash, type: 'recovery', redirect_to: m.redirect_to })}`;
  return Response.json({ mail: await send(db, m.email, resetMail({ name: m.name, link })) });
});
