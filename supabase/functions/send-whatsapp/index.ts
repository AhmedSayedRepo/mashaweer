// Sends one queued customer message (public.outbound_messages) from Mashaweer's own WhatsApp
// number through the WhatsApp Cloud API. Called by the database (pg_net) when a courier picks
// up an order. It only ever sends a row that is still pending, once, so calling it again or
// with a made-up id does nothing.
//
// Secrets (Supabase dashboard -> Edge Functions -> Secrets), set by the project owner:
//   WHATSAPP_TOKEN            permanent System User token with whatsapp_business_messaging
//   WHATSAPP_PHONE_NUMBER_ID  the Phone Number ID of the Mashaweer sender
//   WHATSAPP_API_VERSION      optional, defaults to v23.0
// Without them the message is marked not_configured and the shop app's manual button is the way.
import { createClient } from 'npm:@supabase/supabase-js@2';


type Message = {
  id: string;
  template: string;
  to_phone: string;
  params: { customer_name?: string; shop_name?: string; courier_name?: string; track_token?: string };
  status: string;
};

function templatePayload(m: Message) {
  const p = m.params;
  // Template "order_on_the_way" (Utility, Arabic):
  //   body:   أهلاً {{1}}، طلبك من {{2}} خرج مع الطيار {{3}} وفي الطريق ليك.
  //   button: URL "تابع الطلب" -> https://mashaweer-landing.vercel.app/t/{{1}}
  return {
    messaging_product: 'whatsapp',
    to: m.to_phone.replace(/^\+/, ''),
    type: 'template',
    template: {
      name: m.template,
      language: { code: 'ar' },
      components: [
        {
          type: 'body',
          parameters: [
            { type: 'text', text: p.customer_name ?? 'يا فندم' },
            { type: 'text', text: p.shop_name ?? '' },
            { type: 'text', text: p.courier_name ?? 'الطيار' },
          ],
        },
        { type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: p.track_token ?? '' }] },
      ],
    },
  };
}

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
  const { data: m } = await db.from('outbound_messages').select('id, template, to_phone, params, status').eq('id', id).maybeSingle<Message>();
  if (!m || m.status !== 'pending') return Response.json({ skipped: true });

  const token = Deno.env.get('WHATSAPP_TOKEN');
  const phoneId = Deno.env.get('WHATSAPP_PHONE_NUMBER_ID');
  if (!token || !phoneId) {
    await db.from('outbound_messages').update({ status: 'not_configured' }).eq('id', id).eq('status', 'pending');
    return Response.json({ status: 'not_configured' });
  }

  // Claim the row first so two calls can't both send it.
  const { data: claimed } = await db
    .from('outbound_messages')
    .update({ status: 'sent', sent_at: new Date().toISOString() })
    .eq('id', id)
    .eq('status', 'pending')
    .select('id');
  if (!claimed?.length) return Response.json({ skipped: true });

  const version = Deno.env.get('WHATSAPP_API_VERSION') ?? 'v23.0';
  const res = await fetch(`https://graph.facebook.com/${version}/${phoneId}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(templatePayload(m)),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    await db
      .from('outbound_messages')
      .update({ status: 'failed', sent_at: null, error: String(body?.error?.message ?? res.status).slice(0, 500) })
      .eq('id', id);
    return Response.json({ status: 'failed' }, { status: 502 });
  }
  await db.from('outbound_messages').update({ provider_id: body?.messages?.[0]?.id ?? null }).eq('id', id);
  return Response.json({ status: 'sent' });
});

