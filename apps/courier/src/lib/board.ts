import { getSupabase, useLiveList } from '@mashaweer/mobile';
import { type Database, isMissingFunction } from '@mashaweer/shared';

/** `group_id`: orders in hand for one customer, taken together. */
export type BoardOrder = Database['public']['Functions']['courier_board']['Returns'][number] & { group_id?: string };

async function loadBoard(): Promise<BoardOrder[]> {
  const supabase = getSupabase();
  // Together, so a card never shows alone first and then jumps into its group.
  const [board, groups] = await Promise.all([supabase.rpc('courier_board'), supabase.rpc('courier_groups')]);
  if (board.error) throw board.error;
  // A database that was not updated yet groups nothing.
  if (groups.error && !isMissingFunction(groups.error)) throw groups.error;
  const of = new Map((groups.data ?? []).map((g) => [g.order_id, g.group_id]));
  return (board.data ?? []).map((o) => ({ ...o, group_id: of.get(o.id) }));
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
