import { getSupabase, useLiveList, useLoad } from '@mashaweer/mobile';
import { type Database, isMissingFunction } from '@mashaweer/shared';

export type ShopTransfer = Database['public']['Functions']['shop_transfers']['Returns'][number];

async function loadOn(): Promise<boolean> {
  const { data, error } = await getSupabase().rpc('shop_transfers_on');
  if (isMissingFunction(error)) return false;
  if (error) throw error;
  return !!data;
}

/** Whether this shop has the transfers page: it comes with the plan with Relay. */
export function useTransfersOn(): boolean {
  const { latest } = useLoad(loadOn);
  return !!latest;
}

async function loadTransfers(): Promise<ShopTransfer[]> {
  const { data, error } = await getSupabase().rpc('shop_transfers');
  if (error) throw error;
  return data ?? [];
}

/** The customers' transfers of the last 7 days. */
export function useShopTransfers() {
  return useLiveList<ShopTransfer>(loadTransfers, { tables: ['orders', 'order_transfers'], channel: 'shop-transfers', pollMs: 20000, onScreenOnly: true });
}
