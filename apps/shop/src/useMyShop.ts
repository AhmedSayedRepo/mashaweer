import { getSupabase, useLoad } from '@mashaweer/mobile';
import type { Tables } from '@mashaweer/shared';

export type MyShop = Tables<'shops'> & { zone: { name: string } | null };
export type MySubscription = Pick<Tables<'subscriptions'>, 'starts_on' | 'ends_on'>;

async function loadShop(userId: string): Promise<{ shop: MyShop; subscription: MySubscription | null } | null> {
  const supabase = getSupabase();
  const { data: shop } = await supabase.from('shops').select('*, zone:zones(name)').eq('owner_id', userId).maybeSingle();
  if (!shop) return null;
  const { data: subscription } = await supabase
    .from('subscriptions')
    .select('starts_on, ends_on')
    .eq('shop_id', shop.id)
    .order('ends_on', { ascending: false })
    .limit(1)
    .maybeSingle();
  return { shop, subscription };
}

export function useMyShop() {
  const { data, loading, refresh } = useLoad(loadShop);
  return { shop: data?.shop ?? (data === undefined ? undefined : null), subscription: data?.subscription ?? null, loading, refresh };
}
