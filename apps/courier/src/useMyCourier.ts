import { getSupabase, useLoad } from '@mashaweer/mobile';
import type { Tables } from '@mashaweer/shared';

async function loadCourier(userId: string): Promise<Tables<'couriers'> | null> {
  const { data } = await getSupabase().from('couriers').select('*').eq('id', userId).maybeSingle();
  return data;
}

export function useMyCourier() {
  const { data, loading, refresh } = useLoad(loadCourier);
  return { courier: data, loading, refresh };
}
