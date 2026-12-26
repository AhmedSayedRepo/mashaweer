import { getSupabase } from '@mashaweer/mobile';

/** With an order on its way the phone isn't signed out: its notifications are still wanted. */
export async function shopWorking(): Promise<boolean> {
  const { data, error } = await getSupabase().from('orders').select('id').in('status', ['requested', 'accepted', 'picked_up']).limit(1);
  if (error) throw error;
  return data.length > 0;
}
