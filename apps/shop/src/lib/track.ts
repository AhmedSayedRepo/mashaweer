import { getSupabase, useLiveList } from '@mashaweer/mobile';
import type { Database } from '@mashaweer/shared';
import { type OrderEta, loadEtas } from './eta';
import { type CourierRating, loadCourierRatings } from './rating';

export type TrackedOrder = Database['public']['Functions']['shop_order_map']['Returns'][number] & { eta?: OrderEta; courier_rating?: CourierRating };

/** One order's map data, refreshed on order changes and every 10 seconds for the courier's position. */
export function useTrackedOrder(id: string) {
  const live = useLiveList<TrackedOrder>(
    async () => {
      const [{ data, error }, ratings] = await Promise.all([getSupabase().rpc('shop_order_map', { p_order: id }), loadCourierRatings()]);
      if (error) throw error;
      const order = data?.[0];
      if (!order) return [];
      const live = order.status === 'accepted' || order.status === 'picked_up';
      return [{ ...order, eta: live ? (await loadEtas()).get(id) : undefined, courier_rating: ratings.get(id) }];
    },
    { tables: ['orders'], channel: `shop-track-${id}`, pollMs: 10000 },
  );
  return { order: live.items === null ? undefined : (live.items[0] ?? null), error: live.error, reload: live.reload };
}
