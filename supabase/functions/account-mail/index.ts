// Sends one queued mail (public.account_mails) to a shop or a courier: the welcome when the admin added
// them, or a sign-in code, to the email the admin saved for their number. Called by the database
// (pg_net). The id is all it takes: the address and the code come from the database, a queued row is
// read once, and a made-up id does nothing. The sender is the one saved in the settings.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { send } from '../admin-users/send.ts';
import { codeMail, welcomeMail } from '../admin-users/template.ts';

type Queued = { kind: 'welcome' | 'code'; email: string; phone: string; name: string; role: 'shop' | 'courier' | null; code: string | null };

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('method not allowed', { status: 405 });
  let id: unknown;
  try {
    ({ id } = await req.json());
  } catch {
    return new Response('bad request', { status: 400 });
  }
  if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/i.test(id)) return new Response('bad request', { status: 400 });

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  });
  const { data, error } = await db.rpc('claim_account_mail', { p_id: id });
  if (error) {
    console.error('claim_account_mail', error.code ?? error.message);
    return new Response('failed', { status: 500 });
  }
  const m = (data as Queued[] | null)?.[0];
  if (!m) return new Response('nothing to send');
  // A number that asked for a code before registering has no role yet: the shop app is what creates such.
  const role = m.role === 'courier' ? 'courier' : 'shop';
  const phone = m.phone.replace(/^20/, '0');
  const mail = m.kind === 'welcome' ? welcomeMail({ name: m.name, phone, role }) : m.code ? codeMail({ name: m.name, code: m.code, role }) : null;
  if (!mail) return new Response('nothing to send');
  return Response.json({ mail: await send(db, m.email, mail) });
});
