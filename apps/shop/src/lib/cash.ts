import { getSupabase, useLiveList } from '@mashaweer/mobile';
import { type Database, isMissingFunction, isTransfer } from '@mashaweer/shared';

export type ShopCashRow = Database['public']['Functions']['shop_cash']['Returns'][number];

async function loadCash(): Promise<ShopCashRow[]> {
  const { data, error } = await getSupabase().rpc('shop_cash');
  // A database that was not updated yet has nothing to follow.
  if (isMissingFunction(error)) return [];
  if (error) throw error;
  return data ?? [];
}

/** The money of delivered orders: what is still out, and what came in during the last week. */
export function useShopCash(enabled = true) {
  return useLiveList<ShopCashRow>(enabled ? loadCash : async () => [], { tables: ['orders', 'order_transfers'], channel: 'shop-cash', pollMs: 20000, onScreenOnly: true });
}

/** Still out: with a courier, or a transfer that nobody confirmed. */
export function splitCash(rows: ShopCashRow[]) {
  const out = rows.filter((r) => !r.received_at);
  return {
    withCouriers: out.filter((r) => !isTransfer(r.transfer_state)),
    transfers: out.filter((r) => isTransfer(r.transfer_state)),
    received: rows.filter((r) => r.received_at),
  };
}

export type LateCutRow = Database['public']['Functions']['shop_late_cuts']['Returns'][number];

async function loadCuts(): Promise<LateCutRow[]> {
  const { data, error } = await getSupabase().rpc('shop_late_cuts');
  if (isMissingFunction(error)) return [];
  if (error) throw error;
  return data ?? [];
}

/** What couriers owe a restaurant for orders they were late with, and what came in during the last week. */
export function useLateCuts(enabled = true) {
  return useLiveList<LateCutRow>(enabled ? loadCuts : async () => [], { tables: ['orders'], channel: 'shop-late-cuts', pollMs: 20000, onScreenOnly: true });
}
