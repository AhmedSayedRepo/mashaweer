import { getSupabase, useLiveList } from '@mashaweer/mobile';
import { type Database, isMissingFunction } from '@mashaweer/shared';

export type CourierCashRow = Database['public']['Functions']['courier_cash']['Returns'][number];

async function loadCash(): Promise<CourierCashRow[]> {
  const { data, error } = await getSupabase().rpc('courier_cash');
  // A database that was not updated yet has nothing to follow.
  if (isMissingFunction(error)) return [];
  if (error) throw error;
  return data ?? [];
}

/** What the courier collected and no shop confirmed yet. */
export function useCourierCash(enabled: boolean) {
  return useLiveList<CourierCashRow>(enabled ? loadCash : async () => [], { tables: ['orders'], channel: 'courier-cash', pollMs: 15000 });
}

type Sent = { order_id: string; state: string };

/** The photos of transfers that the courier sent, for the orders in hand. */
export function useSentTransfers(orders: string[]) {
  return useLiveList<Sent>(
    async () => {
      if (!orders.length) return [];
      const { data, error } = await getSupabase().from('order_transfers').select('order_id, state').in('order_id', orders);
      if (error?.code === 'PGRST205') return [];
      if (error) throw error;
      return data;
    },
    { tables: ['orders'], channel: 'courier-transfers', pollMs: 15000 },
  );
}
