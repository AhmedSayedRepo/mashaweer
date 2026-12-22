import { getSupabase, useLiveList } from '@mashaweer/mobile';
import type { Database } from '@mashaweer/shared';

export type BoardOrder = Database['public']['Functions']['courier_board']['Returns'][number];

async function loadBoard(): Promise<BoardOrder[]> {
  const { data, error } = await getSupabase().rpc('courier_board');
  if (error) throw error;
  return data ?? [];
}

/** Open orders in the courier's zone plus the courier's own orders, kept live. */
export function useCourierBoard(enabled: boolean) {
  return useLiveList<BoardOrder>(enabled ? loadBoard : async () => [], {
    tables: ['orders'],
    channel: 'courier-board',
    pollMs: 10000,
  });
}
