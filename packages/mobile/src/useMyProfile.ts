import type { Tables } from '@mashaweer/shared';
import { getSupabase } from './supabase';
import { useLoad } from './useLoad';

async function loadProfile(userId: string): Promise<Tables<'profiles'> | null> {
  const { data } = await getSupabase().from('profiles').select('*').eq('id', userId).maybeSingle();
  return data;
}

export function useMyProfile() {
  const { data, loading, refresh } = useLoad(loadProfile);
  return { profile: data, loading, refresh };
}
