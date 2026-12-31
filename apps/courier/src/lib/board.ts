import { getSupabase, useLiveList } from '@mashaweer/mobile';
import { type Database, isMissingFunction } from '@mashaweer/shared';

/**
 * `group_id`: orders in hand for one customer, taken together. On an order in hand: `value_unknown`, the
 * shop didn't write its value; `shop_wrote_*`, what the shop wrote before a receipt put something else
 * there. (`shop_address` and `shop_phone` are the shop's own.)
 */
export type BoardOrder = Database['public']['Functions']['courier_board']['Returns'][number] & {
  group_id?: string;
  value_unknown?: boolean;
  shop_wrote_address?: string | null;
  shop_wrote_name?: string | null;
  shop_wrote_phone?: string | null;
};

/** What isn't on the board about the orders in hand. A database that wasn't updated answers with nothing. */
async function extras(ids: string[]) {
  if (!ids.length) return { orders: new Map<string, { value_unknown: boolean; shop_address: string | null }>(), contacts: new Map<string, { shop_name: string | null; shop_phone: string | null }>() };
  const supabase = getSupabase();
  const [orders, contacts] = await Promise.all([
    supabase.from('orders').select('id, value_unknown, shop_address').in('id', ids),
    supabase.from('order_contacts').select('order_id, shop_name, shop_phone').in('order_id', ids),
  ]);
  return {
    orders: new Map((orders.data ?? []).map((o) => [o.id, o])),
    contacts: new Map((contacts.data ?? []).map((c) => [c.order_id, c])),
  };
}

async function loadBoard(): Promise<BoardOrder[]> {
  const supabase = getSupabase();
  // Together, so a card never shows alone first and then jumps into its group.
  const [board, groups] = await Promise.all([supabase.rpc('courier_board'), supabase.rpc('courier_groups')]);
  if (board.error) throw board.error;
  // A database that was not updated yet groups nothing.
  if (groups.error && !isMissingFunction(groups.error)) throw groups.error;
  const of = new Map((groups.data ?? []).map((g) => [g.order_id, g.group_id]));
  const more = await extras((board.data ?? []).filter((o) => o.mine).map((o) => o.id));
  return (board.data ?? []).map((o) => ({
    ...o,
    group_id: of.get(o.id),
    value_unknown: more.orders.get(o.id)?.value_unknown,
    shop_wrote_address: more.orders.get(o.id)?.shop_address,
    shop_wrote_name: more.contacts.get(o.id)?.shop_name,
    shop_wrote_phone: more.contacts.get(o.id)?.shop_phone,
  }));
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
