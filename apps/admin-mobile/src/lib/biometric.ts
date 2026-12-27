import AsyncStorage from '@react-native-async-storage/async-storage';
import { getSupabase, noteTouch } from '@mashaweer/mobile';
import { isAuthRetryableFetchError, type Session } from '@supabase/supabase-js';
import { requireOptionalNativeModule } from 'expo';
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import { tr } from '@mashaweer/shared';

/**
 * Opening the app with a fingerprint or face. The password is never kept: the phone keeps the session it
 * already had, and this only decides whether to show it. Signing out puts that session in the phone's
 * secure storage, which only a fingerprint opens, so it can be brought back without password or code.
 */

/**
 * An installed app from before this was added gets this code over the air without the native part,
 * and asking for the library there throws. So look for the native part first.
 */
function library(): typeof import('expo-local-authentication') | null {
  if (!requireOptionalNativeModule('ExpoLocalAuthentication')) return null;
  return require('expo-local-authentication');
}

/** `update`: this Android app needs a newer install. `none`: no sensor. `empty`: no fingerprint or face saved on the phone. */
export type BiometricState = 'ready' | 'empty' | 'none' | 'update';

export async function biometricState(): Promise<BiometricState> {
  const lib = library();
  if (!lib) return Platform.OS === 'android' ? 'update' : 'none';
  try {
    if (!(await lib.hasHardwareAsync())) return 'none';
    return (await lib.isEnrolledAsync()) ? 'ready' : 'empty';
  } catch {
    return 'none';
  }
}

/** The phone's own prompt. False when it was not recognised or the prompt was closed. */
export async function askBiometric(promptMessage: string): Promise<boolean> {
  try {
    // No phone PIN as a second way in: the other way in is the account's password.
    const result = await library()?.authenticateAsync({ promptMessage, cancelLabel: tr('إلغاء'), disableDeviceFallback: true });
    return !!result?.success;
  } catch {
    return false;
  }
}

const key = (userId: string) => `mashaweer-biometric:${userId}`;
export const biometricOn = async (userId: string) => (await AsyncStorage.getItem(key(userId)).catch(() => null)) === '1';
export const setBiometricOn = (userId: string, on: boolean) => (on ? AsyncStorage.setItem(key(userId), '1') : AsyncStorage.removeItem(key(userId)));

function vault(): typeof import('expo-secure-store') | null {
  if (!requireOptionalNativeModule('ExpoSecureStore')) return null;
  return require('expo-secure-store');
}

/** Needs a sensor the phone rates as strong, and an install that has the secure storage. */
export function canStayAfterLogout(): boolean {
  try {
    return !!library() && !!vault()?.canUseBiometricAuthentication();
  } catch {
    return false;
  }
}

/** The session kept after signing out. Android drops its key when a new fingerprint is added to the phone. */
const KEPT = 'mashaweer-admin-session';
/** Whose it is, readable without the fingerprint, so the sign-in page knows to offer it. */
const KEPT_FOR = 'mashaweer-admin-session-for';
const locked = () => ({ requireAuthentication: true, authenticationPrompt: tr('أكّد ببصمتك') });

export const keptUser = () => AsyncStorage.getItem(KEPT_FOR).catch(() => null);

export async function forgetKept(): Promise<void> {
  await AsyncStorage.removeItem(KEPT_FOR).catch(() => {});
  await vault()
    ?.deleteItemAsync(KEPT, locked())
    .catch(() => {});
}

/** Asks for the fingerprint and keeps the session behind it. False when it was not given. */
export async function keepSession(session: Session): Promise<boolean> {
  try {
    const store = vault();
    if (!store) return false;
    await store.setItemAsync(KEPT, JSON.stringify({ userId: session.user.id, token: session.refresh_token }), locked());
    await AsyncStorage.setItem(KEPT_FOR, session.user.id);
    return true;
  } catch {
    await forgetKept();
    return false;
  }
}

/** `closed`: no fingerprint given. `gone`: nothing left to bring back. `offline`: try again later. */
export async function signInWithKept(): Promise<'in' | 'closed' | 'gone' | 'offline'> {
  const store = vault();
  if (!store) return 'gone';
  let kept: { userId: string; token: string } | null;
  try {
    const raw = await store.getItemAsync(KEPT, locked());
    kept = raw ? (JSON.parse(raw) as { userId: string; token: string }) : null;
  } catch {
    return 'closed';
  }
  if (!kept) {
    await forgetKept();
    return 'gone';
  }
  await noteTouch(kept.userId);
  // Said before asking: the session arrives before the answer does, and must not be locked again.
  setProven(true);
  // The server says whether it still stands: not after a new password, a sign-out everywhere or a removal.
  const { error } = await getSupabase().auth.refreshSession({ refresh_token: kept.token });
  if (!error) {
    await forgetKept();
    return 'in';
  }
  setProven(false);
  if (isAuthRetryableFetchError(error)) return 'offline';
  await forgetKept();
  return 'gone';
}

/** The automatic sign-out, for a phone that can get back in with a fingerprint anyway: it locks instead. */
export async function lockInsteadOfLogout(userId: string): Promise<boolean> {
  if (!canStayAfterLogout() || !(await biometricOn(userId))) return false;
  // Not right after the fingerprint or password was just given.
  if (Date.now() - provenAt > 60_000) setProven(false);
  return true;
}

// Whether the person showed who they are (password or fingerprint) since the app was opened or left.
let proven = false;
let provenAt = 0;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export function setProven(value: boolean) {
  if (value) provenAt = Date.now();
  if (value === proven) return;
  proven = value;
  listeners.forEach((listener) => listener());
}

export const useProven = () => useSyncExternalStore(subscribe, () => proven, () => proven);
