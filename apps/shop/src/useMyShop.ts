import { getSupabase, useAutoRefresh, useLoad } from '@mashaweer/mobile';
import { slaMinutes, type Tables } from '@mashaweer/shared';

export type MyShop = Tables<'shops'> & {
  zone: { name: string } | null;
  /** How long an order of this shop may take, in minutes. */
  sla: number;
};
export type MySubscription = Pick<Tables<'subscriptions'>, 'starts_on' | 'ends_on'>;

async function loadShop(userId: string): Promise<{ shop: MyShop; subscription: MySubscription | null; owner: boolean } | null> {
  const supabase = getSupabase();
  // The shop they own, or the one they work in.
  const { data: shop, error } = await supabase.rpc('my_shop').select('*, zone:zones(name)').maybeSingle();
  // Without this, no network would look like "not registered yet".
  if (error) throw error;
  if (!shop) return null;
  // Without an answer the standard time is the usual one.
  const { data: standard } = await supabase.from('app_settings').select('value').eq('key', 'delivery_sla_min').maybeSingle();
  const { data: subscription, error: subError } = await supabase.rpc('my_shop_subscription').maybeSingle();
  if (subError) throw subError;
  return { shop: { ...shop, sla: slaMinutes(shop.sla_minutes, standard?.value) }, subscription, owner: shop.owner_id === userId };
}

export function useMyShop() {
  const { latest, refresh } = useLoad(loadShop);
  // The admin's approval, a new subscription, or an employee's removal shows without anyone pressing
  // anything. Waiting for approval, sooner.
  useAutoRefresh(refresh, latest?.shop.status === 'active' ? 20_000 : 10_000);
  return { shop: latest === undefined ? undefined : (latest?.shop ?? null), subscription: latest?.subscription ?? null, owner: latest?.owner ?? false, loading: latest === undefined, refresh };
}
