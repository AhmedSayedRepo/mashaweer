import { formatEgp, minutesAgoAr } from './orders';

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
  if (n === 1) return 'أوردر واحد';
  if (n === 2) return 'أوردرين';
  return n >= 3 && n <= 10 ? `${n} أوردرات` : `${n} أوردر`;
}

/** What a courier holds for one shop: how much, of how many orders, and since when. */
export function cashLineAr(shop: CashGroup<Cash & { shop_name: string }>, now?: number): string {
  return `${shop.rows[0]!.shop_name}: ${formatEgp(shop.total)}، ${ordersCountAr(shop.rows.length)}، ${minutesAgoAr(shop.since, now)}`;
}

/** The customer sent the money to the shop, so the courier doesn't hold it. A transfer the shop did not find is cash again. */
export function isTransfer(state: string | null | undefined): boolean {
  return !!state && state !== 'refused';
}

/** What the courier has to hand over before the shift can end, or nothing. The database has the last word (set_courier_availability). */
export function shiftHoldAr(orders: number, cash: { amount_egp: number; transfer_state: string | null }[]): string {
  const money = cash.filter((c) => !isTransfer(c.transfer_state)).reduce((n, c) => n + Number(c.amount_egp), 0);
  const todo = [
    orders ? `سلّم ${ordersCountAr(orders)} لسه معاك` : null,
    money ? `سلّم ${formatEgp(money)} للمحل ويدوس «استلمت الفلوس»` : null,
  ].filter(Boolean);
  return todo.length ? `عشان تنهي الوردية: ${todo.join('، و')}.` : '';
}

const TRANSFER_STATE_AR: Record<string, string> = {
  waiting: 'مستني تأكيد',
  checking: 'Relay مستني رسالة البنك',
  no_sms: 'رسالة البنك ما جتش',
  mismatch: 'المبلغ مش مطابق',
  duplicate: 'الصورة دي اتبعتت قبل كده',
  confirmed: 'اتأكد',
};

/** Where the photo of a transfer stands (order_transfers.state). */
export function transferStateAr(state: string): string {
  return TRANSFER_STATE_AR[state] ?? TRANSFER_STATE_AR.waiting!;
}

/** What the shop's owner pastes in Relay: where to ask, and the key that lets it in. */
export function relayLinkCode(url: string, publishableKey: string, key: string): string {
  return [url.replace(/\/+$/, ''), publishableKey, key].join('|');
}
