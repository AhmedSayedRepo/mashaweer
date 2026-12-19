import { getSupabase, useLoad } from '@mashaweer/mobile';
import type { Tables } from '@mashaweer/shared';

type ShopWithSubscription = {
  shop: Tables<'shops'>;
  subscription: Pick<Tables<'subscriptions'>, 'starts_on' | 'ends_on'> | null;
};

async function loadShop(userId: string): Promise<ShopWithSubscription | null> {
  const supabase = getSupabase();
  const { data: shop } = await supabase.from('shops').select('*').eq('owner_id', userId).maybeSingle();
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
