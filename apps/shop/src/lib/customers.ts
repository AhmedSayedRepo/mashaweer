import { getSupabase, useLoad } from '@mashaweer/mobile';
import type { Tables } from '@mashaweer/shared';

export type Customer = Pick<Tables<'shop_customers'>, 'id' | 'phone' | 'name' | 'email' | 'address' | 'lat' | 'lng' | 'orders_count' | 'last_order_at'>;

async function loadCustomers(): Promise<Customer[]> {
  const { data } = await getSupabase()
    .from('shop_customers')
    .select('id, phone, name, email, address, lat, lng, orders_count, last_order_at')
    .order('last_order_at', { ascending: false, nullsFirst: false })
    .order('name')
    .limit(5000);
  return data ?? [];
}

/** The shop's whole customer book (RLS keeps it to the shop's own), most recent customers first. */
export function useCustomers() {
  const { latest, refresh } = useLoad(loadCustomers);
  return { customers: latest ?? null, refresh };
}
