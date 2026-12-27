import { getSupabase, useLiveList } from '@mashaweer/mobile';
import type { Database } from '@mashaweer/shared';
import { type OrderEta, loadEtas } from './eta';
import { type CourierRating, loadCourierRatings } from './rating';

export type ShopOrder = Database['public']['Functions']['shop_board']['Returns'][number] & { eta?: OrderEta; courier_rating?: CourierRating; unserved?: boolean };

export async function loadOrders(): Promise<ShopOrder[]> {
  const [{ data, error }, ratings] = await Promise.all([getSupabase().rpc('shop_board', { p_limit: 30 }), loadCourierRatings()]);
  if (error) throw error;
  let orders: ShopOrder[] = (data ?? []).map((o) => ({ ...o, courier_rating: ratings.get(o.id) }));
  if (orders.some((o) => o.status === 'requested')) {
    // Without an answer the card says only that it is waiting.
    const { data: unserved } = await getSupabase().rpc('unserved_orders');
    const ids = new Set(unserved?.map((u) => u.order_id));
    orders = orders.map((o) => ({ ...o, unserved: ids.has(o.id) }));
  }
  if (!orders.some((o) => o.status === 'accepted' || o.status === 'picked_up')) return orders;
  const etas = await loadEtas();
  return orders.map((o) => ({ ...o, eta: etas.get(o.id) }));
}

/** The shop's recent orders, kept live (status changes over Realtime, courier position by polling). */
export function useShopOrders(enabled: boolean) {
  return useLiveList<ShopOrder>(enabled ? loadOrders : async () => [], {
    tables: ['orders'],
    channel: 'shop-orders',
    // Status changes arrive live; asking again is for the courier's distance and time.
    pollMs: 20000,
  });
}
