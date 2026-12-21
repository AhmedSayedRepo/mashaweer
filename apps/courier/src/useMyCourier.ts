import { getSupabase, useLoad } from '@mashaweer/mobile';
import type { Tables } from '@mashaweer/shared';

export type MyCourier = Tables<'couriers'> & { zone: { name: string } | null };

async function loadCourier(userId: string): Promise<MyCourier | null> {
  const { data } = await getSupabase().from('couriers').select('*, zone:zones(name)').eq('id', userId).maybeSingle();
  return data;
}

export function useMyCourier() {
  const { data, loading, refresh } = useLoad(loadCourier);
  return { courier: data, loading, refresh };
}
