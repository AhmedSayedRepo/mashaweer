import { tr } from './i18n';
/** Kinds of messages to Mashaweer (support_tickets.kind). */
export const TICKET_KIND_AR = {
  complaint: tr('شكوى'),
  payment: tr('الدفع والاشتراك'),
  app: tr('مشكلة في التطبيق'),
  other: tr('سؤال أو حاجة تانية'),
  delete_account: tr('مسح الحساب'),
} as const;
export type TicketKind = keyof typeof TICKET_KIND_AR;

/** The public page about the service. */
export const SITE_URL = 'https://mashaweer-landing.vercel.app';

/** The dashboard in the browser. */
export const ADMIN_WEB_URL = 'https://mashaweer-admin.vercel.app';
/** The shop app in the browser. Were it empty, the account page would have no row for it. */
export const SHOP_WEB_URL: string = 'https://mashaweer-shop-web.vercel.app';

/** The site's form for asking to join, with the kind of account already picked. The admin app lists what it sends. */
export const joinUrl = (role: 'shop' | 'courier') => `${SITE_URL}/?role=${role}#join`;

export const PRIVACY_URL = `${SITE_URL}/privacy`;

const MONTHS = [tr('يناير'), tr('فبراير'), tr('مارس'), tr('أبريل'), tr('مايو'), tr('يونيو'), tr('يوليو'), tr('أغسطس'), tr('سبتمبر'), tr('أكتوبر'), tr('نوفمبر'), tr('ديسمبر')];

/** 2026-12-01 -> "ديسمبر 2026". */
export function monthAr(day: string): string {
  return `${MONTHS[Number(day.slice(5, 7)) - 1]} ${day.slice(0, 4)}`;
}

/** Digits typed on an Arabic keyboard as 0-9, without spaces. */
export function latinDigits(text: string): string {
  return text.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/\s/g, '');
}
