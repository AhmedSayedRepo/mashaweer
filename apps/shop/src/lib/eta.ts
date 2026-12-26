import { getSupabase } from '@mashaweer/mobile';
import { type Database, etaAr, tr } from '@mashaweer/shared';

export type OrderEta = Database['public']['Functions']['shop_order_etas']['Returns'][number];

/** When each order on its way should arrive. Without it the orders still show, so a failure is not one of theirs. */
export async function loadEtas(): Promise<Map<string, OrderEta>> {
  const { data } = await getSupabase().rpc('shop_order_etas');
  return new Map((data ?? []).map((e) => [e.order_id, e]));
}

/** What the shop reads: when the courier reaches them, and when the order reaches the customer. */
export function etaLines({ status, eta }: { status: string; eta?: OrderEta }): string[] {
  if (!eta) return [];
  const lines: string[] = [];
  // The types can't say it, but an order without the customer's pin has no arrival.
  if (status === 'accepted' && eta.pickup_from && eta.pickup_to) {
    const left = etaAr(eta.pickup_from, eta.pickup_to);
    lines.push(left ? tr('الطيار هيوصل المحل {0}', left) : tr('الطيار المفروض يوصل المحل في أي لحظة'));
  }
  if (eta.arrive_from && eta.arrive_to) {
    const left = etaAr(eta.arrive_from, eta.arrive_to);
    lines.push(left ? tr('هيوصل للعميل {0}', left) : tr('المفروض يوصل للعميل في أي لحظة'));
  }
  return lines;
}
