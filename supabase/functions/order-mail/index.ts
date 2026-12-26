// Mails a shop's customer the delivery code and the tracking link when the courier picks up. Called by
// the database (pg_net). The id is all it takes: the address and the rest come from the database, a
// queued row is read once, and a made-up id does nothing. The sender is the one saved in the settings.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { send } from '../admin-users/send.ts';
import { pickupMail } from '../admin-users/template.ts';

/** The same as TRACK_BASE_URL in packages/shared/src/orders.ts (a test holds them together). */
const TRACK = 'https://mashaweer-landing.vercel.app/t/';

type Queued = { email: string; customer_name: string; shop_name: string; courier_name: string; code: string | null; track_token: string };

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
  const { data, error } = await db.rpc('claim_order_mail', { p_id: id });
  if (error) {
    console.error('claim_order_mail', error.code ?? error.message);
    return new Response('failed', { status: 500 });
  }
  const m = (data as Queued[] | null)?.[0];
  if (!m) return new Response('nothing to send');
  const mail = pickupMail({ name: m.customer_name, shop: m.shop_name, courier: m.courier_name, code: m.code, link: TRACK + m.track_token });
  return Response.json({ mail: await send(db, m.email, mail) });
});
