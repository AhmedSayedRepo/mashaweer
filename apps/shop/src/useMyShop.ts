import { getSupabase, useAutoRefresh, useLoad } from '@mashaweer/mobile';
import type { Tables } from '@mashaweer/shared';

export type MyShop = Tables<'shops'> & { zone: { name: string } | null };
export type MySubscription = Pick<Tables<'subscriptions'>, 'starts_on' | 'ends_on'>;

async function loadShop(userId: string): Promise<{ shop: MyShop; subscription: MySubscription | null } | null> {
  const supabase = getSupabase();
  const { data: shop, error } = await supabase.from('shops').select('*, zone:zones(name)').eq('owner_id', userId).maybeSingle();
  // Without this, no network would look like "not registered yet".
  if (error) throw error;
  if (!shop) return null;
  const { data: subscription, error: subError } = await supabase
    .from('subscriptions')
    .select('starts_on, ends_on')
    .eq('shop_id', shop.id)
    .order('ends_on', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (subError) throw subError;
  return { shop, subscription };
}

export function useMyShop() {
  const { latest, refresh } = useLoad(loadShop);
  // The admin's approval or a new subscription shows without anyone pressing anything.
  useAutoRefresh(refresh);
  return { shop: latest === undefined ? undefined : (latest?.shop ?? null), subscription: latest?.subscription ?? null, loading: latest === undefined, refresh };
}
