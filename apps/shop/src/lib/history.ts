import { getSupabase, useAutoRefresh, useLiveList, useLoad } from '@mashaweer/mobile';
import type { Database } from '@mashaweer/shared';
import type { ShopOrder } from './orders';
import { loadCourierRatings } from './rating';

/** The shop's last 200 orders (the most shop_board returns), for the history screen. */
export function useOrderHistory() {
  return useLiveList<ShopOrder>(
    async () => {
      const [{ data, error }, ratings] = await Promise.all([getSupabase().rpc('shop_board', { p_limit: 200 }), loadCourierRatings()]);
      if (error) throw error;
      return (data ?? []).map((o) => ({ ...o, courier_rating: ratings.get(o.id) }));
    },
    { tables: ['orders'], channel: 'shop-history', pollMs: 60000, onScreenOnly: true },
  );
}

export type ShopMonth = Database['public']['Functions']['shop_month_summary']['Returns'][number];

async function loadMonths(): Promise<ShopMonth[]> {
  const { data, error } = await getSupabase().rpc('shop_month_summary');
  if (error) throw error;
  return data;
}

/** Totals of the last 12 months, counted by the server because the list above stops at 200 orders. */
export function useMonths() {
  const { latest, refresh } = useLoad(loadMonths);
  useAutoRefresh(refresh, 60_000);
  return { months: latest ?? [], refresh };
}
