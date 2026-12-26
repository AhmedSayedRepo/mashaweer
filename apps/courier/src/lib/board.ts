import { getSupabase, useLiveList } from '@mashaweer/mobile';
import type { Database } from '@mashaweer/shared';

export type BoardOrder = Database['public']['Functions']['courier_board']['Returns'][number];

async function loadBoard(): Promise<BoardOrder[]> {
  const { data, error } = await getSupabase().rpc('courier_board');
  if (error) throw error;
  return data ?? [];
}

/**
 * Open orders in the courier's zone plus the courier's own orders, kept live. The live connection tells a
 * courier about their own orders only: a new open one is found by asking, or by its push (useOrderAlert).
 */
export function useCourierBoard(enabled: boolean) {
  return useLiveList<BoardOrder>(enabled ? loadBoard : async () => [], {
    tables: ['orders'],
    channel: 'courier-board',
    pollMs: 5000,
  });
}
