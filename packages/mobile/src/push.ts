import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';
import { logError, logEvent } from './log';
import { savePushToken } from './push-token';
import { getSupabase } from './supabase';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

/**
 * Registers this phone for order notifications (courier: new orders; shop: courier accepted,
 * picked up, delivered). Returns false where push can't work: Expo Go on Android (since SDK 53),
 * simulators, an APK built without Firebase (google-services.json), or when the user says no.
 */
export async function registerForPush(): Promise<boolean> {
  if (!Device.isDevice || Constants.executionEnvironment === ExecutionEnvironment.StoreClient) return false;
  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('orders', {
        name: 'الأوردرات',
        importance: AndroidImportance.MAX,
        sound: 'default',
        vibrationPattern: [0, 400, 200, 400],
      });
    }
    let { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') status = (await Notifications.requestPermissionsAsync()).status;
    if (status !== 'granted') {
      logEvent('warn', 'push.denied', `permission ${status}`);
      return false;
    }
    const projectId = Constants.expoConfig?.extra?.eas?.projectId as string | undefined;
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    const { error } = await getSupabase().rpc('register_push_token', { p_token: token });
    if (!error) {
      await savePushToken(token);
      logEvent('info', 'push.ready');
    }
    return !error;
  } catch (e) {
    logError('push.failed', e, undefined, 'warn');
    return false;
  }
}
