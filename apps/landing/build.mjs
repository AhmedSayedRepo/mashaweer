// Builds the pages in public/ from src/: injects the shared design tokens, the public address of the database and the QR codes.
// Run: node apps/landing/build.mjs   (Node 22.18+ strips the TypeScript types of tokens.ts on import)
import { readFile, writeFile } from 'node:fs/promises';
import QRCode from 'qrcode';
import { durationAr, etaAr } from '../../packages/shared/src/eta.ts';
import { courierTerms } from '../../packages/shared/src/courier-terms.ts';
import { MAP_TILES, RIDER_SVG, turnTo } from '../../packages/shared/src/map.ts';
import { ratingAr } from '../../packages/shared/src/rating.ts';
import { cssVariables } from '../../packages/shared/src/tokens.ts';

const here = new URL('.', import.meta.url);
const SITE = 'https://mashaweer-landing.vercel.app';
const qr = async (path) => (await QRCode.toString(SITE + path, { type: 'svg', margin: 0, errorCorrectionLevel: 'M', color: { dark: '#10232B', light: '#FFFFFF' } })).replace(/<\?xml[^>]*>/, '');

// Where someone without the app asks for their data to be erased; Play wants one before the apps go public.
const CONTACT = '';
// Night glass by the computer's or phone's dark mode, and by itself from 7 in the evening to 6 in the morning
// (the same rule as the apps: schemeFor). Set before the first paint.
const THEME = `(function(){var d=document.documentElement,q=matchMedia('(prefers-color-scheme: dark)');function set(){var s=localStorage.getItem('mashaweer-scheme'),h=new Date().getHours();d.dataset.theme=s==='light'||s==='dark'?s:q.matches||h>=19||h<6?'dark':'light'}set();q.addEventListener('change',set);document.addEventListener('visibilitychange',set)})()`;
// The ground behind every public page. Fixed by itself rather than by background-attachment, which iPhones ignore.
const GROUND = 'body::before{content:"";position:fixed;inset:0;z-index:-1;pointer-events:none;background:var(--glass-page)}:root[data-theme=dark]{color-scheme:dark}';

// The copied functions look their words up with tr. The page is Arabic only: the words as written.
const PLAIN_TR = 'const tr = (ar, ...values) => ar.replace(/\\{(\\d+)\\}/g, (_, i) => String(values[Number(i)]));';

const values = {
  THEME: `<script>${THEME}</script>`,
  TOKENS: `${cssVariables()}\n${GROUND}`,
  // Meant to be public: without an account it opens public_order_track, the customer's rating and location link, latest_apps asking to join (request_signup, request_courier_signup and their photos) and courier_terms only.
  SUPABASE_URL: 'https://xsruopliktoktcixeeqe.supabase.co',
  SUPABASE_KEY: 'sb_publishable_qMQZZX5-jEDjl49rPyIVKQ_y2ldZ7kZ',
  TILE_URL: JSON.stringify(MAP_TILES.url),
  TILE_OPTIONS: JSON.stringify(MAP_TILES.options),
  // The page says the time and the rating in the same words as the shop's app, and turns the motorcycle the
  // same way. Their types are already stripped.
  SHARED_FUNCTIONS: `${PLAIN_TR}\n${durationAr}\n${etaAr}\n${ratingAr}\n${turnTo}`,
  RIDER_SVG: JSON.stringify(RIDER_SVG),
  TERMS_FUNCTION: `${PLAIN_TR}\n${courierTerms}`,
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
