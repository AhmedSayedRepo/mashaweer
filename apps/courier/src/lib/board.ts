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
 * courier about their own orders only: a new open one comes by its push, which loads the list at once
 * (useOrderAlert), and asking every 15 seconds catches one whose push was lost.
 */
export function useCourierBoard(enabled: boolean) {
  return useLiveList<BoardOrder>(enabled ? loadBoard : async () => [], {
    tables: ['orders'],
    channel: 'courier-board',
    pollMs: 15000,
  });
}
