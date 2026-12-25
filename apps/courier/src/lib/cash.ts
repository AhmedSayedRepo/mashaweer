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
  return useLiveList<CourierCashRow>(enabled ? loadCash : async () => [], { tables: ['orders'], channel: 'courier-cash', pollMs: 15000, onScreenOnly: true });
}

export type OrderPayment = Database['public']['Functions']['courier_payments']['Returns'][number];

async function loadPayments(): Promise<OrderPayment[]> {
  const { data, error } = await getSupabase().rpc('courier_payments');
  if (isMissingFunction(error)) return [];
  if (error) throw error;
  return data ?? [];
}

/** For the orders in hand with money to collect: what the shop takes, how the customer pays, and the transfer's state. */
export function useOrderPayments(enabled: boolean) {
  return useLiveList<OrderPayment>(enabled ? loadPayments : async () => [], { tables: ['orders'], channel: 'courier-payments', pollMs: 15000, onScreenOnly: true });
}
