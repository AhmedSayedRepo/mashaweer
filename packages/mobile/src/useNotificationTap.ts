import * as Notifications from 'expo-notifications';
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import { tapOnce } from './tap-once';

/** Calls `onTap` with the data of a notification the person presses, also when the press is what opened the app. */
export function useNotificationTap(onTap: (data: Record<string, unknown>) => void) {
  const latest = useRef(onTap);
  useEffect(() => {
    latest.current = onTap;
  });
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const pass = tapOnce((data) => latest.current(data));
    const take = (tap: Notifications.NotificationResponse | null) => {
      if (!tap) return;
      // Forgotten once taken, or the app would act on it again when it restarts for an update.
      Notifications.clearLastNotificationResponse();
      pass(tap);
    };
    const sub = Notifications.addNotificationResponseReceivedListener(take);
    take(Notifications.getLastNotificationResponse());
    return () => sub.remove();
  }, []);
}
