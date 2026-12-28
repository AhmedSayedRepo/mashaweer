import { cairoToday } from './subscription';
import { dateLocale, tr } from './i18n';

type Finished = {
  status: string;
  requested_at: string;
  delivered_at?: string | null;
  cancelled_at?: string | null;
  delivery_fee_egp: number;
  order_value_egp: number;
};

export type HistoryDay<T> = {
  /** Cairo date, YYYY-MM-DD. */
  day: string;
  delivered: number;
  cancelled: number;
  /** Delivery fees of the delivered orders (what the couriers earned from this shop). */
  fees: number;
  /** Order values the couriers collected on delivered orders. */
  collected: number;
  orders: T[];
};

const minutesBetween = (from: string, to: string) => Math.max(0, Math.round((Date.parse(to) - Date.parse(from)) / 60_000));

/**
 * The minutes a delivery really took: from the shop asking for a courier to the order being recorded as
 * delivered, the same span as the average in the reports. Null while it is on its way or when cancelled.
 */
export function deliveryMinutes(o: { status: string; requested_at: string; delivered_at?: string | null }): number | null {
  if (o.status !== 'delivered' || !o.delivered_at) return null;
  return Math.max(1, minutesBetween(o.requested_at, o.delivered_at));
}

/**
 * The minutes from each step of an order to the next one that happened. Counted from the first step, so
 * that the rounded parts add up to the rounded whole. Null for the first step and for a missing one.
 */
export function stepMinutes(times: (string | null | undefined)[]): (number | null)[] {
  const start = times[0];
  let last = 0;
  return times.map((at, i) => {
    if (i === 0 || !start || !at) return null;
    const soFar = minutesBetween(start, at);
    const gap = soFar - last;
    last = soFar;
    return gap;
  });
}

const ACTIVE = new Set(['requested', 'accepted', 'picked_up']);

export function isActiveOrder(status: string): boolean {
  return ACTIVE.has(status);
}

/** Finished orders (delivered or cancelled) grouped by the Cairo day they ended, newest day first. */
export function groupOrdersByDay<T extends Finished>(orders: T[]): HistoryDay<T>[] {
  const days = new Map<string, HistoryDay<T>>();
  for (const o of orders) {
    if (o.status !== 'delivered' && o.status !== 'cancelled') continue;
    const ended = (o.status === 'delivered' ? o.delivered_at : o.cancelled_at) ?? o.requested_at;
    const day = cairoToday(new Date(ended));
    let d = days.get(day);
    if (!d) {
      d = { day, delivered: 0, cancelled: 0, fees: 0, collected: 0, orders: [] };
      days.set(day, d);
    }
    d.orders.push(o);
    if (o.status === 'delivered') {
      d.delivered += 1;
      d.fees += Number(o.delivery_fee_egp) || 0;
      d.collected += Number(o.order_value_egp) || 0;
    } else {
      d.cancelled += 1;
    }
  }
  return [...days.values()].sort((a, b) => (a.day < b.day ? 1 : -1));
}

const DAY_MS = 86_400_000;

/** "النهارده" / "امبارح" for the two latest days; null for older days (show the date instead). */
export function relativeDayAr(day: string, today: string = cairoToday()): string | null {
  const diff = Math.round((Date.parse(today) - Date.parse(day)) / DAY_MS);
  if (diff === 0) return tr('النهارده');
  if (diff === 1) return tr('امبارح');
  return null;
}

/** Time of day in Cairo, like "3:05 م". */
export function cairoTimeAr(iso: string): string {
  try {
    return new Intl.DateTimeFormat(dateLocale(), { hour: 'numeric', minute: '2-digit', timeZone: 'Africa/Cairo' }).format(new Date(iso));
  } catch {
    return iso.slice(11, 16);
  }
}

/** The orders that were on their way a moment ago and are delivered now. */
export function deliveredSince<T extends { id: string; status: string }>(before: readonly T[], now: readonly T[]): T[] {
  const onTheWay = new Set(before.filter((o) => isActiveOrder(o.status)).map((o) => o.id));
  return now.filter((o) => o.status === 'delivered' && onTheWay.has(o.id));
}
