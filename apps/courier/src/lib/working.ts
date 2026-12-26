import { getSupabase } from '@mashaweer/mobile';

/** On shift, or with an order in hand: the phone isn't signed out, however long it was left. */
export async function courierWorking(userId: string): Promise<boolean> {
  const supabase = getSupabase();
  const [me, orders] = await Promise.all([
    supabase.from('couriers').select('is_available').eq('id', userId).maybeSingle(),
    supabase.from('orders').select('id').eq('courier_id', userId).in('status', ['accepted', 'picked_up']).limit(1),
  ]);
  if (me.error || orders.error) throw me.error ?? orders.error;
  return !!me.data?.is_available || orders.data.length > 0;
}
