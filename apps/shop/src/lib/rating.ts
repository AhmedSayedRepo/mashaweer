import { getSupabase } from '@mashaweer/mobile';
import type { Database } from '@mashaweer/shared';

export type CourierRating = Database['public']['Functions']['shop_courier_ratings']['Returns'][number];

/** What customers think of the courier of each order. Without it the orders still show, so a failure is not one of theirs. */
export async function loadCourierRatings(): Promise<Map<string, CourierRating>> {
  const { data } = await getSupabase().rpc('shop_courier_ratings');
  return new Map((data ?? []).map((r) => [r.order_id, r]));
}
