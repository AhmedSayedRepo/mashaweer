import { getSupabase, useLiveList } from '@mashaweer/mobile';
import type { ShopOrder } from './orders';

/** The shop's last 200 orders (the most shop_board returns), for the history screen. */
export function useOrderHistory() {
  return useLiveList<ShopOrder>(
    async () => {
      const { data, error } = await getSupabase().rpc('shop_board', { p_limit: 200 });
      if (error) throw error;
      return data ?? [];
    },
    { tables: ['orders'], channel: 'shop-history', pollMs: 60000 },
  );
}
