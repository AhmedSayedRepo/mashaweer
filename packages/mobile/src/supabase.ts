import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { loggedFetch, type Database } from '@mashaweer/shared';
import { AppState, Platform } from 'react-native';
import { logRequest } from './log';

export type MashaweerClient = SupabaseClient<Database>;

let client: MashaweerClient | null = null;

/**
 * One Supabase client per app, configured from EXPO_PUBLIC_SUPABASE_URL and
 * EXPO_PUBLIC_SUPABASE_ANON_KEY (publishable key; safe in the app because RLS guards the data).
 */
export function getSupabase(): MashaweerClient {
  if (client) return client;
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    throw new Error('EXPO_PUBLIC_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_ANON_KEY are not set (see .env.example)');
  }
  client = createClient<Database>(url, key, {
    auth: {
      storage: Platform.OS === 'web' ? undefined : AsyncStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
    global: { fetch: loggedFetch((input, init) => fetch(input, init), logRequest) },
  });

  // Refresh tokens only while the app is in the foreground.
  AppState.addEventListener('change', (state) => {
    if (state === 'active') client?.auth.startAutoRefresh();
    else client?.auth.stopAutoRefresh();
  });
  return client;
}
