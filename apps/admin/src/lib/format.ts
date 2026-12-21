import { subscriptionState, type SubscriptionState } from '@mashaweer/shared';

const dateFmt = new Intl.DateTimeFormat('ar-EG-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const weekdayFmt = new Intl.DateTimeFormat('ar-EG-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });

/** 2026-12-23 -> "23 ديسمبر 2026" */
export function formatDate(iso: string) {
  return dateFmt.format(new Date(`${iso}T00:00:00Z`));
}

/** 2026-12-21 -> "الاثنين، 21 ديسمبر" */
export function formatWeekday(iso: string) {
  return weekdayFmt.format(new Date(`${iso}T00:00:00Z`));
}

/** Egyptian Arabic count of days: يوم / يومين / 3 أيام / 11 يوم. */
export function daysAr(n: number) {
  if (n === 1) return 'يوم';
  if (n === 2) return 'يومين';
  if (n >= 3 && n <= 10) return `${n} أيام`;
  return `${n} يوم`;
}

export type SubscriptionView = { state: SubscriptionState; label: string; tone: 'ok' | 'warn' | 'bad' | 'none' };

/** What the admin reads in the subscription column for a shop's latest subscription end date. */
export function subscriptionView(endsOn: string | undefined, today: string): SubscriptionView {
  const state = subscriptionState(endsOn ?? null, today);
  switch (state.kind) {
    case 'none':
      return { state, label: 'مفيش اشتراك متسجّل', tone: 'none' };
    case 'expired': {
      const ago = Math.round((Date.parse(today) - Date.parse(endsOn!)) / 86_400_000);
      return { state, label: ago <= 0 ? 'خلص النهارده' : `خلص من ${daysAr(ago)}`, tone: 'bad' };
    }
    case 'ending_soon':
      return { state, label: state.daysLeft === 1 ? 'آخر يوم النهارده' : `فاضل ${daysAr(state.daysLeft)}`, tone: 'warn' };
    default:
      return { state, label: `لحد ${formatDate(endsOn!)}`, tone: 'ok' };
  }
}
