// WhatsApp tells this function about every message people send to Mashaweer's number. A message with the
// word of a sign-in lets its sender in (confirm_whatsapp_login). It never answers, so nothing is charged.
// Deployed with verify_jwt off: Meta signs each call, and one without the right signature is refused.
//
// Secrets (Supabase dashboard -> Edge Functions -> Secrets), set by the project owner:
//   WHATSAPP_APP_SECRET    the Meta app's App secret
//   WHATSAPP_VERIFY_TOKEN  any long word, typed again where Meta asks for "Verify token"
import { hasSignature, senderTexts } from './message.ts';

const URL_ = Deno.env.get('SUPABASE_URL')!;
const KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

Deno.serve(async (req) => {
  if (req.method === 'GET') {
    const q = new URL(req.url).searchParams;
    const token = Deno.env.get('WHATSAPP_VERIFY_TOKEN');
    if (token && q.get('hub.mode') === 'subscribe' && q.get('hub.verify_token') === token) return new Response(q.get('hub.challenge') ?? '');
    return new Response('forbidden', { status: 403 });
  }
  if (req.method !== 'POST') return new Response('method not allowed', { status: 405 });

  const body = await req.text();
  const secret = Deno.env.get('WHATSAPP_APP_SECRET');
  if (!secret || !(await hasSignature(secret, body, req.headers.get('x-hub-signature-256')))) return new Response('forbidden', { status: 403 });

  let messages: ReturnType<typeof senderTexts>;
  try {
    messages = senderTexts(JSON.parse(body));
  } catch {
    return new Response('bad request', { status: 400 });
  }
  for (const m of messages) {
    const res = await fetch(`${URL_}/rest/v1/rpc/confirm_whatsapp_login`, {
      method: 'POST',
      headers: { apikey: KEY, authorization: `Bearer ${KEY}`, 'content-type': 'application/json' },
      body: JSON.stringify({ p_phone: m.from, p_text: m.text }),
    });
    // Meta sends it again after an error.
    if (!res.ok) {
      console.error('confirm_whatsapp_login', res.status);
      return new Response('try again', { status: 500 });
    }
  }
  return new Response('ok');
});
