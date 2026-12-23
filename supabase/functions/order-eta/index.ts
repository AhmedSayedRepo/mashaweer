// How long the road still takes for an order on its way. Called by the database (pg_net) as the courier
// moves. claim_order_route hands out the points only when the database asked, and once, so calling this
// by hand or with a made-up id does nothing.
//
// Secret, optional (Supabase dashboard -> Edge Functions -> Secrets):
//   TOMTOM_API_KEY   free key from developer.tomtom.com: the road with live traffic
// Without it, or past the day's free share, the road without traffic is used (see routes.ts).
import { type Answer, type Point, readRoad, readTraffic, roadUrl, trafficUrl } from './routes.ts';

const URL_ = Deno.env.get('SUPABASE_URL')!;
const KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

async function rpc(name: string, body: unknown) {
  const res = await fetch(`${URL_}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: { apikey: KEY, authorization: `Bearer ${KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${name}: ${res.status}`);
  return res.status === 204 ? null : res.json();
}

async function ask(service: string, url: string, readAnswer: (body: unknown) => Answer | null): Promise<Answer | null> {
  try {
    const res = await fetch(url, { headers: { 'user-agent': 'delivery-eta/1.0' }, signal: AbortSignal.timeout(8000) });
    const answer = res.ok ? readAnswer(await res.json()) : null;
    // Never the address of the question: it carries the key and where the customer lives.
    if (!answer) console.error(`${service}: no answer (${res.status})`);
    return answer;
  } catch (e) {
    console.error(`${service}: ${(e as Error).name}`);
    return null;
  }
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('method not allowed', { status: 405 });
  const id = (await req.json().catch(() => null))?.id;
  if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/i.test(id)) return new Response('bad request', { status: 400 });
  try {
    const [r] = await rpc('claim_order_route', { p_order: id });
    if (!r) return Response.json({ skipped: true });
    const toShop = r.shop_lat !== null;
    const toCustomer = r.customer_lat !== null;
    const points: Point[] = [{ lat: r.from_lat, lng: r.from_lng }];
    if (toShop) points.push({ lat: r.shop_lat, lng: r.shop_lng });
    if (toCustomer) points.push({ lat: r.customer_lat, lng: r.customer_lng });
    if (points.length < 2) return Response.json({ skipped: true });

    const key = Deno.env.get('TOMTOM_API_KEY');
    let answer = key && r.traffic_ok ? await ask('traffic', trafficUrl(points, key), (b) => readTraffic(b, points.length)) : null;
    if (!answer && r.road_ok) answer = await ask('road', roadUrl(points), (b) => readRoad(b, points.length));
    if (!answer) return Response.json({ skipped: true });

    await rpc('save_order_route', {
      p_order: id,
      p_status: r.status,
      p_source: answer.source,
      p_to_shop_s: toShop ? answer.legs[0] : null,
      p_to_customer_s: toCustomer ? answer.legs[answer.legs.length - 1] : null,
    });
    return Response.json({ source: answer.source });
  } catch (e) {
    console.error(e);
    return new Response('try again', { status: 500 });
  }
});
