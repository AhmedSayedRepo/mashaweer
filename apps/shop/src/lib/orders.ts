import { getSupabase, useLiveList } from '@mashaweer/mobile';
import type { Database } from '@mashaweer/shared';
import { type OrderEta, loadEtas } from './eta';
import { type CourierRating, loadCourierRatings } from './rating';

export type ShopOrder = Database['public']['Functions']['shop_board']['Returns'][number] & { eta?: OrderEta; courier_rating?: CourierRating };

export async function loadOrders(): Promise<ShopOrder[]> {
  const [{ data, error }, ratings] = await Promise.all([getSupabase().rpc('shop_board', { p_limit: 30 }), loadCourierRatings()]);
  if (error) throw error;
  const orders: ShopOrder[] = (data ?? []).map((o) => ({ ...o, courier_rating: ratings.get(o.id) }));
  if (!orders.some((o) => o.status === 'accepted' || o.status === 'picked_up')) return orders;
  const etas = await loadEtas();
  return orders.map((o) => ({ ...o, eta: etas.get(o.id) }));
}

/** The shop's recent orders, kept live (status changes over Realtime, courier position by polling). */
export function useShopOrders(enabled: boolean) {
  return useLiveList<ShopOrder>(enabled ? loadOrders : async () => [], {
    tables: ['orders'],
    channel: 'shop-orders',
    pollMs: 10000,
  });
}
