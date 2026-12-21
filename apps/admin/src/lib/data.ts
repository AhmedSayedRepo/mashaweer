import { cairoToday } from '@mashaweer/shared';
import { cache } from 'react';
import { requireAdmin, type getSupabase } from './supabase';

type Client = Awaited<ReturnType<typeof getSupabase>>;

/** Everything the admin screens read. The network is small, so one load serves every page. */
export async function loadNetwork(supabase: Client) {
  const today = cairoToday();
  const [shops, couriers, subs, passes, orders, profiles] = await Promise.all([
    supabase.from('shops').select('id, owner_id, name, category, status, address_text, zones(name), profiles(phone)').order('created_at'),
    supabase.from('couriers').select('id, plate_number, status, is_available, zones(name), profiles(full_name, phone)').order('created_at'),
    supabase.from('subscriptions').select('shop_id, ends_on').order('ends_on', { ascending: false }),
    supabase.from('courier_day_passes').select('courier_id').eq('pass_date', today),
    supabase
      .from('orders')
      .select(
        'id, status, requested_at, accepted_at, picked_up_at, delivered_at, cancelled_at, dropoff_address, delivery_fee_egp, order_value_egp, shops(name), couriers(plate_number, profiles(full_name, phone))',
      )
      .order('requested_at', { ascending: false })
      .limit(200),
    supabase.from('profiles').select('id, phone, role, created_at').in('role', ['shop', 'courier']),
  ]);

  const latestSub = new Map<string, string>();
  for (const s of subs.data ?? []) if (!latestSub.has(s.shop_id)) latestSub.set(s.shop_id, s.ends_on);
  const paidToday = new Set((passes.data ?? []).map((p) => p.courier_id));
  const error = shops.error ?? couriers.error ?? subs.error ?? passes.error ?? orders.error ?? profiles.error;

  // Accounts that signed in but never registered a shop or a courier: usually someone who
  // opened the wrong app first. The admin can switch their type.
  const shopOwners = new Set((shops.data ?? []).map((s) => s.owner_id));
  const courierIds = new Set((couriers.data ?? []).map((c) => c.id));
  const unregistered = (profiles.data ?? []).filter((p) => (p.role === 'shop' ? !shopOwners.has(p.id) : !courierIds.has(p.id)));

  return {
    today,
    shops: shops.data ?? [],
    couriers: couriers.data ?? [],
    orders: orders.data ?? [],
    unregistered,
    latestSub,
    paidToday,
    error,
  };
}

export type Network = Awaited<ReturnType<typeof loadNetwork>>;
export type Shop = Network['shops'][number];
export type Courier = Network['couriers'][number];
export type Order = Network['orders'][number];

/** The network for the signed-in admin, loaded once per request and shared by the layout and the page. */
export const getNetwork = cache(async () => {
  const { supabase } = await requireAdmin();
  return loadNetwork(supabase);
});
