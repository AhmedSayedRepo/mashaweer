import { getSupabase, useLiveList } from '@mashaweer/mobile';
import type { Database } from '@mashaweer/shared';

export type TrackedOrder = Database['public']['Functions']['shop_order_map']['Returns'][number];

/** One order's map data, refreshed on order changes and every 10 seconds for the courier's position. */
export function useTrackedOrder(id: string) {
  const live = useLiveList<TrackedOrder>(
    async () => {
      const { data, error } = await getSupabase().rpc('shop_order_map', { p_order: id });
      if (error) throw error;
      return data ?? [];
    },
    { tables: ['orders'], channel: `shop-track-${id}`, pollMs: 10000 },
  );
  return { order: live.items === null ? undefined : (live.items[0] ?? null), error: live.error, reload: live.reload };
}
