// Builds the pages in public/ from src/: injects the shared design tokens and the Expo Go QR codes.
// Run: node apps/landing/build.mjs   (Node 22.18+ strips the TypeScript types of tokens.ts on import)
import { readFile, writeFile } from 'node:fs/promises';
import QRCode from 'qrcode';
import { MAP_TILES } from '../../packages/shared/src/map.ts';
import { cssVariables } from '../../packages/shared/src/tokens.ts';

const here = new URL('.', import.meta.url);
const expo = (projectId) => `exp://u.expo.dev/${projectId}?channel-name=preview&runtime-version=1.0.0`;
const links = {
  SHOP_EXP: expo('6ee5dfbb-d36a-43d9-a042-2496d14459b6'), // apps/shop/app.json extra.eas.projectId
  COURIER_EXP: expo('66088ac8-9c6b-4e7b-b03f-4199d7917d53'), // apps/courier/app.json extra.eas.projectId
};
const qr = (text) => QRCode.toString(text, { type: 'svg', margin: 0, errorCorrectionLevel: 'M', color: { dark: '#10232B', light: '#FFFFFF' } });

let html = await readFile(new URL('src/index.html', here), 'utf8');
const values = {
  TOKENS: cssVariables(),
  ...links,
  QR_SHOP: (await qr(links.SHOP_EXP)).replace(/<\?xml[^>]*>/, ''),
  QR_COURIER: (await qr(links.COURIER_EXP)).replace(/<\?xml[^>]*>/, ''),
};
html = html.replace(/\{\{(\w+)\}\}/g, (m, k) => {
  if (!(k in values)) throw new Error(`Unknown placeholder ${m}`);
  return values[k].replaceAll('&', k.endsWith('_EXP') ? '&amp;' : '&');
});
await writeFile(new URL('public/index.html', here), html);
console.log('wrote public/index.html');

// The customer's tracking page (/t/<token>, see vercel.json). The publishable key is meant to be public;
// the page can only call public_order_track.
const track = (await readFile(new URL('src/track.html', here), 'utf8')).replace(/\{\{(\w+)\}\}/g, (m, k) => {
  const v = {
    TOKENS: cssVariables(),
    TILE_URL: JSON.stringify(MAP_TILES.url),
    TILE_OPTIONS: JSON.stringify(MAP_TILES.options),
    SUPABASE_URL: 'https://xsruopliktoktcixeeqe.supabase.co',
    SUPABASE_KEY: 'sb_publishable_qMQZZX5-jEDjl49rPyIVKQ_y2ldZ7kZ',
  }[k];
  if (v === undefined) throw new Error(`Unknown placeholder ${m}`);
  return v;
});
await writeFile(new URL('public/track.html', here), track);
console.log('wrote public/track.html');

// The privacy policy (/privacy), which Google Play asks for. CONTACT is where someone without the app
// asks for their data to be erased; Play wants one there before the apps go public.
const CONTACT = '';
const privacy = (await readFile(new URL('src/privacy.html', here), 'utf8'))
  .replace('{{TOKENS}}', cssVariables())
  .replace('{{CONTACT}}', CONTACT && `<p>من غير التطبيق: ابعت طلبك من رقم الموبايل المسجّل على <bdi>${CONTACT}</bdi>.</p>`);
await writeFile(new URL('public/privacy.html', here), privacy);
console.log('wrote public/privacy.html');
