import { formatEgp, minutesAgoAr } from './orders';
import { tr } from './i18n';

type Cash = { amount_egp: number; delivered_at: string };

export type CashGroup<T> = {
  key: string;
  total: number;
  /** When the oldest of these orders was delivered: how long the money has been out. */
  since: string;
  /** Oldest first. */
  rows: T[];
};

/** Money still out, added up per person or shop. Whoever has held it longest comes first. */
export function groupCash<T extends Cash>(rows: T[], keyOf: (row: T) => string): CashGroup<T>[] {
  const groups = new Map<string, CashGroup<T>>();
  for (const row of [...rows].sort((a, b) => Date.parse(a.delivered_at) - Date.parse(b.delivered_at))) {
    const key = keyOf(row);
    const group = groups.get(key) ?? { key, total: 0, since: row.delivered_at, rows: [] };
    group.total += Number(row.amount_egp) || 0;
    group.rows.push(row);
    groups.set(key, group);
  }
  return [...groups.values()];
}

/** أوردر واحد / أوردرين / 3 أوردرات / 11 أوردر. */
export function ordersCountAr(n: number): string {
  if (n === 1) return tr('أوردر واحد');
  if (n === 2) return tr('أوردرين');
  return n >= 3 && n <= 10 ? tr('{0} أوردرات', n) : tr('{0} أوردر', n);
}

/** What a courier holds for one shop: how much, of how many orders, and since when. */
export function cashLineAr(shop: CashGroup<Cash & { shop_name: string }>, now?: number): string {
  return tr('{0}: {1}، {2}، {3}', shop.rows[0]!.shop_name, formatEgp(shop.total), ordersCountAr(shop.rows.length), minutesAgoAr(shop.since, now));
}

/** The customer sent the money to the shop, so the courier doesn't hold it. A transfer the shop did not find is cash again. */
export function isTransfer(state: string | null | undefined): boolean {
  return !!state && state !== 'refused';
}

/** What the courier has to hand over before the shift can end, or nothing. The database has the last word (set_courier_availability). */
export function shiftHoldAr(orders: number, cash: { amount_egp: number; transfer_state: string | null }[]): string {
  const money = cash.filter((c) => !isTransfer(c.transfer_state)).reduce((n, c) => n + Number(c.amount_egp), 0);
  const todo = [
    orders ? tr('سلّم {0} لسه معاك', ordersCountAr(orders)) : null,
    money ? tr('سلّم {0} للمحل ويدوس «استلمت الفلوس»', formatEgp(money)) : null,
  ].filter(Boolean);
  return todo.length ? tr('عشان تنهي الوردية: {0}.', todo.join(tr('، و'))) : '';
}

const TRANSFER_STATE_AR: Record<string, string> = {
  waiting: tr('مستني تأكيد'),
  checking: tr('Relay مستني رسالة البنك'),
  no_sms: tr('رسالة البنك ما جتش'),
  mismatch: tr('المبلغ مش مطابق'),
  duplicate: tr('الصورة دي اتبعتت قبل كده'),
  confirmed: tr('اتأكد'),
};

/** Where the photo of a transfer stands (order_transfers.state). */
export function transferStateAr(state: string): string {
  return TRANSFER_STATE_AR[state] ?? TRANSFER_STATE_AR.waiting!;
}
