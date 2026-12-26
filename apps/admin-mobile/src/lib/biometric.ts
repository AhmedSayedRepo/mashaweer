import AsyncStorage from '@react-native-async-storage/async-storage';
import { requireOptionalNativeModule } from 'expo';
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import { tr } from '@mashaweer/shared';

/**
 * Opening the app with a fingerprint or face. The password is never kept: the phone keeps the session it
 * already had, and this only decides whether to show it.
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

// Whether the person showed who they are (password or fingerprint) since the app was opened or left.
let proven = false;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export function setProven(value: boolean) {
  if (value === proven) return;
  proven = value;
  listeners.forEach((listener) => listener());
}

export const useProven = () => useSyncExternalStore(subscribe, () => proven, () => proven);
