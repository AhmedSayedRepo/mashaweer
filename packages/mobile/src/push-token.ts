import AsyncStorage from '@react-native-async-storage/async-storage';
import { getSupabase } from './supabase';

const KEY = 'mashaweer-push-token';

/** Remembers which token this phone registered, to take it back at sign-out. */
export async function savePushToken(token: string) {
  await AsyncStorage.setItem(KEY, token);
}

/**
 * Stops this account's notifications on this phone. Call before signing out (it needs the session).
 * Signing out never waits on it for long, and goes on if it fails.
 */
export async function forgetPushToken(waitMs = 3000): Promise<void> {
  try {
    const token = await AsyncStorage.getItem(KEY);
    if (!token) return;
    await Promise.race([
      getSupabase().rpc('unregister_push_token', { p_token: token }),
      new Promise((resolve) => setTimeout(resolve, waitMs)),
    ]);
    await AsyncStorage.removeItem(KEY);
  } catch {
    // Offline: the token moves to the next account that signs in on this phone.
  }
}
