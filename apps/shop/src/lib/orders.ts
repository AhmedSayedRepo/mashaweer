import { getSupabase, useLiveList } from '@mashaweer/mobile';
import type { Database } from '@mashaweer/shared';

export type ShopOrder = Database['public']['Functions']['shop_board']['Returns'][number];

export async function loadOrders(): Promise<ShopOrder[]> {
  const { data, error } = await getSupabase().rpc('shop_board', { p_limit: 30 });
  if (error) throw error;
  return data ?? [];
}

/** The shop's recent orders, kept live (status changes over Realtime, courier position by polling). */
export function useShopOrders(enabled: boolean) {
  return useLiveList<ShopOrder>(enabled ? loadOrders : async () => [], {
    tables: ['orders'],
    channel: 'shop-orders',
    pollMs: 10000,
  });
}
