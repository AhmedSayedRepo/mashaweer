import { daysAr, formatDate } from '@mashaweer/mobile';
import { subscriptionState, type SubscriptionState, tr, dateLocale } from '@mashaweer/shared';
import type { Courier, Network } from './data';

let weekdayFmt: Intl.DateTimeFormat | null = null;
let timeFmt: Intl.DateTimeFormat | null = null;
try {
  weekdayFmt = new Intl.DateTimeFormat(dateLocale(), {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  });
  timeFmt = new Intl.DateTimeFormat(dateLocale(), {
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'Africa/Cairo',
  });
} catch {
  weekdayFmt = null;
}

/** 2026-12-21 -> "الاثنين، 21 ديسمبر" */
export function formatWeekday(iso: string) {
  return weekdayFmt ? weekdayFmt.format(new Date(`${iso}T00:00:00Z`)) : iso;
}

/** A timestamp as Cairo clock time, "7:45 م". */
export function formatTime(iso: string) {
  return timeFmt ? timeFmt.format(new Date(iso)) : iso.slice(11, 16);
}

export type Tone = 'ok' | 'warn' | 'bad' | 'none';
export type SubscriptionView = { state: SubscriptionState; label: string; tone: Tone };

/** What the admin reads for a shop's latest subscription end date (same wording as the web dashboard). */
export function subscriptionView(endsOn: string | undefined, today: string): SubscriptionView {
  const state = subscriptionState(endsOn ?? null, today);
  switch (state.kind) {
    case 'none':
      return { state, label: tr('مفيش اشتراك متسجّل'), tone: 'none' };
    case 'expired': {
      const ago = Math.round((Date.parse(today) - Date.parse(endsOn!)) / 86_400_000);
      return { state, label: ago <= 0 ? tr('خلص النهارده') : tr('خلص من {0}', daysAr(ago)), tone: 'bad' };
    }
    case 'ending_soon':
      return {
        state,
        label: state.daysLeft === 1 ? tr('آخر يوم النهارده') : tr('فاضل {0}', daysAr(state.daysLeft)),
        tone: 'warn',
      };
    default:
      return { state, label: tr('لحد {0}', formatDate(endsOn!)), tone: 'ok' };
  }
}

export function courierName(c: {
  profiles?: { full_name?: string | null } | null;
  plate_number?: string | null;
}) {
  return c.profiles?.full_name?.trim() || (c.plate_number ? tr('طيار {0}', c.plate_number) : tr('طيار من غير اسم'));
}

export type CourierOption = {
  id: string;
  name: string;
  plate: string | null;
  available: boolean;
  paid: boolean;
  zone?: string | null;
};

/** Approved couriers to hand an order to: on shift with today's pass first, then the rest. */
export function courierOptions(net: Network): CourierOption[] {
  const rank = (c: Courier) => (c.is_available ? 0 : 2) + (net.paidToday.has(c.id) ? 0 : 1);
  return net.couriers
    .filter((c) => c.status === 'approved')
    .sort((a, b) => rank(a) - rank(b))
    .map((c) => ({
      id: c.id,
      name: courierName(c),
      plate: c.plate_number,
      available: c.is_available,
      paid: net.paidToday.has(c.id),
      zone: c.zones?.name,
    }));
}

/** 29 days after the start: a month's subscription ends on its 30th day. */
export const MONTH_DAYS = 29;
export const DEFAULT_SUBSCRIPTION_EGP = 2500;
export const DEFAULT_DAY_PASS_EGP = 50;
