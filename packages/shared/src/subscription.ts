import { addDays } from './report';
import { tr } from './i18n';
export const SUBSCRIPTION_WARNING_DAYS = 5;

export type SubscriptionState =
  | { kind: 'none' }
  | { kind: 'active' }
  | { kind: 'ending_soon'; daysLeft: number }
  | { kind: 'expired' };

/** Today's date in Cairo as YYYY-MM-DD (matches public.cairo_today() in the database). */
export function cairoToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(now);
}

const DAY_MS = 86_400_000;

/** endsOn is inclusive (the subscription still works on that day). */
export function subscriptionState(endsOn: string | null, today: string = cairoToday()): SubscriptionState {
  if (!endsOn) return { kind: 'none' };
  const daysLeft = Math.round((Date.parse(endsOn) - Date.parse(today)) / DAY_MS) + 1;
  if (daysLeft <= 0) return { kind: 'expired' };
  if (daysLeft <= SUBSCRIPTION_WARNING_DAYS) return { kind: 'ending_soon', daysLeft };
  return { kind: 'active' };
}

/** Where a renewal starts: the day after the last paid day, or today when nothing is running. */
export function nextSubscriptionStart(endsOn: string | null | undefined, today: string = cairoToday()): string {
  return endsOn && endsOn >= today ? addDays(endsOn, 1) : today;
}

/** The two subscriptions a shop can have. */
export function subscriptionPlanAr(withRelay: boolean): string {
  return withRelay ? tr('مشاوير مع Relay') : tr('مشاوير لوحده');
}

export const PAYMENT_METHOD_AR: Record<string, string> = {
  cash: tr('كاش'),
  vodafone_cash: tr('فودافون كاش'),
  instapay: 'InstaPay',
  paymob: tr('أونلاين'),
};
