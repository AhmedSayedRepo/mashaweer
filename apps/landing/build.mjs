// Builds the pages in public/ from src/: injects the shared design tokens, the public address of the database and the QR codes.
// Run: node apps/landing/build.mjs   (Node 22.18+ strips the TypeScript types of tokens.ts on import)
// Vercel builds these pages from main.
import { readFile, writeFile } from 'node:fs/promises';
import QRCode from 'qrcode';
import { durationAr, etaAr } from '../../packages/shared/src/eta.ts';
import { MAP_TILES, RIDER_SVG, turnTo } from '../../packages/shared/src/map.ts';
import { ratingAr } from '../../packages/shared/src/rating.ts';
import { cssVariables } from '../../packages/shared/src/tokens.ts';

const here = new URL('.', import.meta.url);
const SITE = 'https://mashaweer-landing.vercel.app';
const qr = async (path) => (await QRCode.toString(SITE + path, { type: 'svg', margin: 0, errorCorrectionLevel: 'M', color: { dark: '#10232B', light: '#FFFFFF' } })).replace(/<\?xml[^>]*>/, '');

// Where someone without the app asks for their data to be erased; Play wants one before the apps go public.
const CONTACT = '';
const values = {
  TOKENS: cssVariables(),
  // Meant to be public: without an account it opens public_order_track, the customer's rating and location link, latest_apps and request_signup only.
  SUPABASE_URL: 'https://xsruopliktoktcixeeqe.supabase.co',
  SUPABASE_KEY: 'sb_publishable_qMQZZX5-jEDjl49rPyIVKQ_y2ldZ7kZ',
  TILE_URL: JSON.stringify(MAP_TILES.url),
  TILE_OPTIONS: JSON.stringify(MAP_TILES.options),
  // The page says the time and the rating in the same words as the shop's app, and turns the motorcycle the
  // same way. Their types are already stripped.
  SHARED_FUNCTIONS: `${durationAr}\n${etaAr}\n${ratingAr}\n${turnTo}`,
  RIDER_SVG: JSON.stringify(RIDER_SVG),
  QR_SHOP: await qr('/get/shop'),
  QR_COURIER: await qr('/get/courier'),
  CONTACT: CONTACT && `<p>من غير التطبيق: ابعت طلبك من رقم الموبايل المسجّل على <bdi>${CONTACT}</bdi>.</p>`,
};

// track is /t/<token>, location is /l/<token> and get is /get/<app>, see vercel.json. Google Play asks for privacy.
for (const page of ['index', 'track', 'location', 'get', 'privacy']) {
  const html = (await readFile(new URL(`src/${page}.html`, here), 'utf8')).replace(/\{\{(\w+)\}\}/g, (m, k) => {
    if (!(k in values)) throw new Error(`Unknown placeholder ${m}`);
    return values[k];
  });
  await writeFile(new URL(`public/${page}.html`, here), html);
  console.log(`wrote public/${page}.html`);
}
