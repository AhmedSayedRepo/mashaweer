import type { Enums } from './database.types';
import { durationAr } from './eta';
import { currentLang, tr } from './i18n';
import { SITE_URL } from './support';

export type OrderStatus = Enums<'order_status'>;

/** How each order status reads in the apps and the dashboard. */
export const ORDER_STATUS_AR: Record<OrderStatus, string> = {
  requested: tr('مستني طيار'),
  accepted: tr('الطيار جاي يستلم'),
  picked_up: tr('في الطريق للعميل'),
  delivered: tr('اتسلّم'),
  cancelled: tr('اتلغى'),
};

/** An order that nobody accepted for this long is flagged to the admin. */
export const STALE_ORDER_SECONDS = 180;

export function isStaleOrder(status: OrderStatus, requestedAt: string, now: number = Date.now()): boolean {
  return status === 'requested' && now - new Date(requestedAt).getTime() >= STALE_ORDER_SECONDS * 1000;
}

/** A courier with an order whose phone has been silent for this long is flagged to the admin. */
export const LOST_COURIER_SECONDS = 300;

/** `seenAt` is the courier's last position. The clock starts at accepting, for one who was off before. */
export function isLostCourier(
  order: { status: OrderStatus; accepted_at: string | null },
  seenAt: string | null | undefined,
  now: number = Date.now(),
): boolean {
  if (order.status !== 'accepted' && order.status !== 'picked_up') return false;
  const last = Math.max(seenAt ? Date.parse(seenAt) : 0, order.accepted_at ? Date.parse(order.accepted_at) : 0);
  return now - last >= LOST_COURIER_SECONDS * 1000;
}

/** A courier on shift whose position stopped arriving, with or without an order. `seenAt` is their last position. */
export function isSilentCourier(
  courier: { status: Enums<'courier_status'>; is_available: boolean },
  seenAt: string | null | undefined,
  now: number = Date.now(),
): boolean {
  if (courier.status !== 'approved' || !courier.is_available) return false;
  return !seenAt || now - Date.parse(seenAt) >= LOST_COURIER_SECONDS * 1000;
}

/** "350 م" under a kilometre, otherwise "2.4 كم". */
export function formatDistanceAr(meters: number | null | undefined): string {
  if (meters == null || !Number.isFinite(meters)) return '';
  if (meters < 1000) return tr('{0} م', Math.max(10, Math.round(meters / 10) * 10));
  return tr('{0} كم', (meters / 1000).toFixed(1));
}

/** 25 -> "25 جنيه", 12.5 -> "12.5 جنيه". */
export function formatEgp(value: number | string | null | undefined): string {
  const n = Number(value ?? 0);
  return tr('{0} جنيه', Number.isInteger(n) ? n : n.toFixed(2).replace(/0$/, ''));
}

/** Minutes since a time, in Egyptian Arabic: "دلوقتي", "من دقيقة", "من 5 دقايق", "من ساعة و 10 دقايق". */
export function minutesAgoAr(iso: string, now: number = Date.now()): string {
  const mins = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60000));
  if (mins < 1) return tr('دلوقتي');
  // Not tr('من {0}'): elsewhere those words mean "from".
  return currentLang() === 'en' ? `${durationAr(mins)} ago` : `من ${durationAr(mins)}`;
}

/**
 * Reads coordinates out of what a shop might paste for the customer's location: "29.97, 31.08",
 * or a Google Maps link carrying them (…/@29.97,31.08,17z, ?q=29.97,31.08, ?ll=…).
 * Short links (maps.app.goo.gl) carry no coordinates and return null.
 */
export function parseLatLng(input: string): { lat: number; lng: number } | null {
  const text = input.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/٫/g, '.');
  const patterns = [/@(-?\d+\.\d+),\s*(-?\d+\.\d+)/, /[?&](?:q|ll|query|destination)=(-?\d+\.\d+)(?:,|%2C)\s*(-?\d+\.\d+)/i, /^\s*(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)\s*$/];
  for (const p of patterns) {
    const m = p.exec(text);
    if (m) {
      const lat = Number(m[1]);
      const lng = Number(m[2]);
      if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) return { lat, lng };
    }
  }
  return null;
}

/** Public page where the end customer follows an order (apps/landing, /t/<token>). */
export const TRACK_BASE_URL = 'https://mashaweer-landing.vercel.app/t/';

/** WhatsApp bold. A star inside the text itself would end the bold early. */
const bold = (text: string) => `*${text.replace(/\*/g, '').trim()}*`;

/** The WhatsApp text a shop sends its customer by hand: where the order is, the delivery code on a line of its own when there is one, then the link. */
export function trackMessageAr(o: { status: string; customer_name?: string | null; shop_name: string; courier_name?: string | null; track_token: string; delivery_code?: string | null }): string {
  const hello = o.customer_name?.trim() ? `أهلاً ${o.customer_name.trim()}،` : 'أهلاً بحضرتك،';
  const shop = bold(o.shop_name);
  const courier = o.courier_name?.trim() ? `الطيار ${bold(o.courier_name.trim().split(/\s+/)[0]!)}` : 'الطيار';
  const line =
    o.status === 'picked_up'
      ? `طلبك من ${shop} خرج مع ${courier} وفي الطريق ليك.`
      : o.status === 'accepted'
        ? `${courier} رايح ${shop} يستلم طلبك.`
        : `طلبك من ${shop} بيتجهّز.`;
  const code = o.delivery_code ? `كود التسليم: ${bold(o.delivery_code)}\nقوله للطيار لما تستلم الطلب، مش قبل كده.` : null;
  const link = `تابع طلبك على الخريطة:\n${TRACK_BASE_URL}${o.track_token}`;
  return [`${hello}\n${line}`, code, link].filter(Boolean).join('\n\n');
}

/** Public page where the customer sends their own location (apps/landing, /l/<token>). */
export const LOCATION_BASE_URL = 'https://mashaweer-landing.vercel.app/l/';

/** The WhatsApp text that asks a customer where they are. */
export function locationMessageAr(o: { customer_name?: string | null; shop_name: string; token: string }): string {
  const hello = o.customer_name?.trim() ? `أهلاً ${o.customer_name.trim()}` : 'أهلاً بحضرتك';
  return `${hello}، معاك ${o.shop_name}. عشان الطيار يوصلك من غير ما يتوه، افتح اللينك ده ودوس «شارك موقعي»:\n${LOCATION_BASE_URL}${o.token}`;
}

/**
 * What the admin sends to someone signing in, while there is no SMS provider. Laid out like the customer's message,
 * and it ends with the site's address, which WhatsApp shows with the site's picture. No other six digits in it:
 * the app's paste button takes the code from the whole message.
 */
export function loginCodeMessageAr(code: string, name?: string | null): string {
  const hello = name?.trim() ? `أهلاً ${name.trim()}،` : 'أهلاً بحضرتك،';
  return [
    `${hello}\nده كود الدخول لتطبيق ${bold('مشاوير')}.`,
    `كود الدخول: ${bold(code)}\nصالح 10 دقايق. اكتبه في التطبيق، أو انسخ الرسالة ودوس «لصق الكود».\nلو مش إنت اللي طلبته، متديهوش لحد.`,
    `اعرف أكتر عن مشاوير:\n${SITE_URL}`,
  ].join('\n\n');
}

/** What someone signing in sends to Mashaweer's WhatsApp. `word` ties the message to the phone that is waiting. */
export function whatsAppLoginMessageAr(word: string): string {
  return `أنا بدخل على تطبيق مشاوير دلوقتي.\n${word}\nلو حد تاني طلب منك تبعت الرسالة دي، ماتبعتهاش.`;
}

/** wa.me link that opens WhatsApp on the customer's chat with the text ready. */
export function whatsAppLink(phoneE164: string, text: string): string {
  return `https://wa.me/${phoneE164.replace(/^\+/, '')}?text=${encodeURIComponent(text)}`;
}

/** Straight-line distance in metres between two points (haversine). Good enough to sort couriers by nearness. */
export function distanceMeters(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6_371_000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** The server puts this before the note of an order whose pin was only guessed from the address. */
const ROUGH_PIN = 'الدبوس على الخريطة تقريبي، اسأل العميل على المكان بالظبط.';

/** A courier's order note, with the rough-pin warning taken out so that a card can show it as a warning. */
export function splitOrderNote(note: string | null | undefined): { roughPin: boolean; note: string } {
  const text = note ?? '';
  if (!text.startsWith(ROUGH_PIN)) return { roughPin: false, note: text };
  return { roughPin: true, note: text.slice(ROUGH_PIN.length).replace(/^ — /, '') };
}

/** 1 -> "عميل واحد", 2 -> "عميلين", 4 -> "4 عملاء", 25 -> "25 عميل". */
export function customersCountAr(n: number): string {
  if (n === 1) return tr('عميل واحد');
  if (n === 2) return tr('عميلين');
  return n >= 3 && n <= 10 ? tr('{0} عملاء', n) : tr('{0} عميل', n);
}
