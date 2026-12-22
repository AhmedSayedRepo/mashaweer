import { getSupabase, useAutoRefresh, useLoad } from '@mashaweer/mobile';
import type { Tables } from '@mashaweer/shared';

export type MyShop = Tables<'shops'> & { zone: { name: string } | null };
export type MySubscription = Pick<Tables<'subscriptions'>, 'starts_on' | 'ends_on'>;

async function loadShop(userId: string): Promise<{ shop: MyShop; subscription: MySubscription | null; owner: boolean } | null> {
  const supabase = getSupabase();
  // The shop they own, or the one they work in.
  const { data: shop, error } = await supabase.rpc('my_shop').select('*, zone:zones(name)').maybeSingle();
  // Without this, no network would look like "not registered yet".
  if (error) throw error;
  if (!shop) return null;
  const { data: subscription, error: subError } = await supabase.rpc('my_shop_subscription').maybeSingle();
  if (subError) throw subError;
  return { shop, subscription, owner: shop.owner_id === userId };
}

export function useMyShop() {
  const { latest, refresh } = useLoad(loadShop);
  // The admin's approval or a new subscription shows without anyone pressing anything.
  useAutoRefresh(refresh);
  return { shop: latest === undefined ? undefined : (latest?.shop ?? null), subscription: latest?.subscription ?? null, owner: latest?.owner ?? false, loading: latest === undefined, refresh };
}
