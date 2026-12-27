import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { getSupabase } from './supabase';

/** Where Supabase keeps the session: sb-<project>-auth-token, and what goes with it. */
const isSessionKey = (key: string) => /^sb-.+-auth-token/.test(key);

/**
 * Ends the session on this phone, whatever the server says. With no answer from it, what is stored
 * here is removed by hand; signing out again then has nothing to ask the server, and tells the app.
 */
export async function endSession(scope: 'global' | 'local'): Promise<void> {
  const { auth } = getSupabase();
  const { error } = await auth.signOut({ scope }).catch((e: unknown) => ({ error: e }));
  if (!error) return;
  await dropSession();
}

/** Takes the session off this phone without telling the server. */
export async function dropSession(): Promise<void> {
  await AsyncStorage.multiRemove((await AsyncStorage.getAllKeys()).filter(isSessionKey));
  // Nothing is stored any more, so this asks the server nothing and tells the app.
  await getSupabase().auth.signOut({ scope: 'local' }).catch(() => {});
}

/** The notifications already on the phone belong to the account that left. */
export async function clearNotifications(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    Notifications.clearLastNotificationResponse();
    await Notifications.dismissAllNotificationsAsync();
  } catch {
    // Expo Go has no notifications to clear.
  }
}
