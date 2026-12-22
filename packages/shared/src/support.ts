/** Kinds of messages to Mashaweer (support_tickets.kind). */
export const TICKET_KIND_AR = {
  complaint: 'شكوى',
  payment: 'الدفع والاشتراك',
  app: 'مشكلة في التطبيق',
  other: 'سؤال أو حاجة تانية',
  delete_account: 'مسح الحساب',
} as const;
export type TicketKind = keyof typeof TICKET_KIND_AR;

/** The public page about the service. */
export const SITE_URL = 'https://mashaweer-landing.vercel.app';

export const PRIVACY_URL = `${SITE_URL}/privacy`;

const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

/** 2026-12-01 -> "ديسمبر 2026". */
export function monthAr(day: string): string {
  return `${MONTHS[Number(day.slice(5, 7)) - 1]} ${day.slice(0, 4)}`;
}

/** Digits typed on an Arabic keyboard as 0-9, without spaces. */
export function latinDigits(text: string): string {
  return text.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/\s/g, '');
}
