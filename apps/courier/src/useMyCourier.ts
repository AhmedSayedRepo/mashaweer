import { getSupabase, useAutoRefresh, useLoad } from '@mashaweer/mobile';
import type { Tables } from '@mashaweer/shared';

export type MyCourier = Tables<'couriers'> & { zone: { name: string } | null; profile: { full_name: string } | null };

async function loadCourier(userId: string): Promise<MyCourier | null> {
  const { data, error } = await getSupabase()
    .from('couriers')
    .select('*, zone:zones(name), profile:profiles(full_name)')
    .eq('id', userId)
    .maybeSingle();
  // Without this, no network would look like "not registered yet".
  if (error) throw error;
  return data;
}

export function useMyCourier() {
  const { latest, refresh } = useLoad(loadCourier);
  // The admin's approval, suspension, or end of the shift shows without anyone pressing anything. Waiting for
  // approval, sooner.
  useAutoRefresh(refresh, latest?.status === 'approved' ? 15_000 : 10_000);
  return { courier: latest, loading: latest === undefined, refresh };
}
