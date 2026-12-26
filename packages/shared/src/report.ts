import { durationAr } from './eta';
import { cairoToday } from './subscription';
import { tr } from './i18n';

/** Shape of admin_report(p_from, p_to). Postgres numerics arrive as numbers, averages may be null. */
export type ReportDay = { day: string; orders: number; delivered: number; cancelled: number };
export type ReportShop = { id: string; name: string; orders: number; delivered: number; cancelled: number; avg_delivery_min: number | null };
export type ReportCourier = { id: string; name: string; plate: string; delivered: number; fees: number; avg_delivery_min: number | null };
export type AdminReport = {
  from: string;
  to: string;
  totals: {
    orders: number;
    delivered: number;
    cancelled: number;
    open: number;
    delivery_fees: number;
    avg_accept_min: number | null;
    avg_delivery_min: number | null;
  };
  days: ReportDay[];
  shops: ReportShop[];
  couriers: ReportCourier[];
  income: { subscriptions: number; subscriptions_count: number; day_passes: number; day_passes_count: number };
};

/** Adds `n` days to a YYYY-MM-DD date. */
export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Every day from `from` to `to`, with zeros for days that had no orders, so a chart has no gaps. */
export function fillReportDays(days: ReportDay[], from: string, to: string): ReportDay[] {
  const byDay = new Map(days.map((d) => [d.day, d]));
  const out: ReportDay[] = [];
  for (let day = from; day <= to && out.length < 400; day = addDays(day, 1)) {
    out.push(byDay.get(day) ?? { day, orders: 0, delivered: 0, cancelled: 0 });
  }
  return out;
}

export type ReportRange = { key: string; label: string; from: string; to: string };

/** The ranges the reports page offers, ending today (Cairo). */
export function reportRanges(today: string): ReportRange[] {
  const monthStart = `${today.slice(0, 8)}01`;
  return [
    { key: 'today', label: tr('النهارده'), from: today, to: today },
    { key: '7d', label: tr('آخر 7 أيام'), from: addDays(today, -6), to: today },
    { key: '30d', label: tr('آخر 30 يوم'), from: addDays(today, -29), to: today },
    { key: 'month', label: tr('الشهر ده'), from: monthStart, to: today },
  ];
}

/** 12.5 -> "12.5 دقيقة", 434 -> "7 ساعات و 14 دقيقة", null -> "—". */
export function minutesAr(value: number | null | undefined): string {
  if (value == null || Number.isNaN(Number(value))) return '—';
  const n = Math.round(Number(value) * 10) / 10;
  // Past an hour, a count of minutes has to be worked out in the reader's head.
  if (n >= 60) return durationAr(Math.round(n));
  if (n === 1) return tr('دقيقة');
  if (n === 2) return tr('دقيقتين');
  return Number.isInteger(n) && n >= 3 && n <= 10 ? tr('{0} دقايق', n) : tr('{0} دقيقة', n);
}

/** Share of delivered orders, as a whole percent; null when there were no orders. */
export function deliveredRate(t: { orders: number; delivered: number }): number | null {
  return t.orders ? Math.round((t.delivered / t.orders) * 100) : null;
}

/** A YYYY-MM-DD date, as it comes from an address bar or a route. */
export const isDay = (v: string | null | undefined): v is string => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));

/** Whether a moment falls in these Cairo days, both ends included: how the report counts an order. */
export function inCairoDays(at: string | null | undefined, from: string, to: string): boolean {
  if (!at) return false;
  const day = cairoToday(new Date(at));
  return day >= from && day <= to;
}

/** UTC bounds wide enough to hold every moment of these Cairo days, summer time or not. Filter with inCairoDays after. */
export function queryBounds(from: string, to: string): { since: string; until: string } {
  return { since: `${addDays(from, -1)}T00:00:00Z`, until: `${addDays(to, 2)}T00:00:00Z` };
}
