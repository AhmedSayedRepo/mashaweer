// The photo of the receipt on the customer's tracking page: /functions/v1/order-receipt?t=<tracking token>.
//
// The customer has no account, and the photos are private. The token in their link is what lets them
// in, exactly as it does for public_order_track; order_receipt_file checks it. The answer sends the
// browser to an address of the photo that works for a minute. Deployed with verify_jwt off.
const URL_ = Deno.env.get('SUPABASE_URL')!;
const KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

const answer = (status: number, body: string | null, more: Record<string, string> = {}) =>
  new Response(body, { status, headers: { 'cache-control': 'no-store', 'referrer-policy': 'no-referrer', 'x-robots-tag': 'noindex', ...more } });

async function ask(path: string, body: unknown) {
  const res = await fetch(URL_ + path, {
    method: 'POST',
    headers: { apikey: KEY, authorization: `Bearer ${KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${path}: ${res.status}`);
  return res.json();
}

Deno.serve(async (req) => {
  if (req.method !== 'GET') return answer(405, 'method not allowed');
  const token = new URL(req.url).searchParams.get('t') ?? '';
  if (!/^[0-9a-f]{32}$/.test(token)) return answer(404, 'not found');
  try {
    const file: string | null = await ask('/rest/v1/rpc/order_receipt_file', { p_token: token });
    if (!file) return answer(404, 'not found');
    const { signedURL } = await ask(`/storage/v1/object/sign/order-receipts/${file}`, { expiresIn: 60 });
    // Without the host: the photo is on the same one as this function, whatever name the server calls itself by.
    return answer(302, null, { location: `/storage/v1${signedURL}` });
  } catch (e) {
    console.error(e);
    return answer(500, 'try again');
  }
});
