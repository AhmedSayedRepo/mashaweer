// The photo of a customer's transfer, for the shop's Relay: GET /functions/v1/relay-transfer?id=<order id>
// with the shop's key in the x-relay-key header.
//
// The photos are private and Relay has no account. relay_transfer_file checks the key and that the
// order is that shop's. Deployed with verify_jwt off.
const URL_ = Deno.env.get('SUPABASE_URL')!;
const KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const AS_SERVER = { apikey: KEY, authorization: `Bearer ${KEY}` };

const answer = (status: number, body: BodyInit | null, more: Record<string, string> = {}) =>
  new Response(body, { status, headers: { 'cache-control': 'no-store', ...more } });

Deno.serve(async (req) => {
  if (req.method !== 'GET') return answer(405, 'method not allowed');
  const id = new URL(req.url).searchParams.get('id') ?? '';
  const key = req.headers.get('x-relay-key') ?? '';
  if (!/^[0-9a-f]{64}$/.test(key) || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id)) return answer(404, 'not found');
  try {
    const found = await fetch(`${URL_}/rest/v1/rpc/relay_transfer_file`, {
      method: 'POST',
      headers: { ...AS_SERVER, 'content-type': 'application/json' },
      body: JSON.stringify({ p_key: key, p_id: id }),
    });
    // A wrong key and a wrong order read the same from outside.
    const file: string | null = found.ok ? await found.json() : null;
    if (found.status >= 500) throw new Error(`relay_transfer_file: ${found.status}`);
    if (!file) return answer(404, 'not found');
    const photo = await fetch(`${URL_}/storage/v1/object/order-receipts/${file}`, { headers: AS_SERVER });
    if (!photo.ok) {
      // A photo that is not there is this transfer's alone: Relay goes on with the others. Storage says so with a 400.
      const why = await photo.json().catch(() => null);
      if (photo.status === 404 || String(why?.statusCode) === '404') return answer(404, 'not found');
      throw new Error(`photo: ${photo.status}`);
    }
    return answer(200, photo.body, { 'content-type': photo.headers.get('content-type') ?? 'application/octet-stream' });
  } catch (e) {
    console.error(e);
    return answer(500, 'try again');
  }
});
