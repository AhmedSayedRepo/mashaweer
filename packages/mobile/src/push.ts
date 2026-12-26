import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Linking, Platform } from 'react-native';
import { askSheet } from './AskSheet';
import { logError, logEvent } from './log';
import { oneAtATime, permissionStep } from './permission-step';
import { savePushToken } from './push-token';
import { getSupabase } from './supabase';
import { tr } from '@mashaweer/shared';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

const ASKED_KEY = 'mashaweer-push-asked';

/** ready: orders ring. off: the person has notifications turned off. unavailable: they can't work here, whatever the person allows. */
export type PushState = 'ready' | 'off' | 'unavailable';

/** Says why before the system asks, once; `pressed` means the person has just read why and pressed the button. */
async function allowPush(why: string, pressed: boolean): Promise<boolean> {
  const now = await Notifications.getPermissionsAsync();
  const asked = !!(await AsyncStorage.getItem(ASKED_KEY).catch(() => null));
  const step = permissionStep({ granted: now.granted, canAskAgain: now.canAskAgain, asked, pressed });
  if (step === 'start') return true;
  if (step === 'settings') await Linking.openSettings();
  if (step !== 'ask') return false;
  const yes = pressed || (await askSheet({ icon: 'bell-ring-outline', title: tr('خلي الأوردرات توصلك أول بأول'), lines: [why], ok: tr('شغّل الإشعارات') }));
  await AsyncStorage.setItem(ASKED_KEY, '1').catch(() => {});
  return yes && (await Notifications.requestPermissionsAsync()).granted;
}

/**
 * Registers this phone for order notifications (courier: new orders; shop: courier accepted,
 * picked up, delivered). Push can't work in Expo Go on Android (since SDK 53), in simulators, or in
 * an APK built without Firebase (google-services.json).
 */
export async function registerForPush({ why, pressed = false }: { why: string; pressed?: boolean }): Promise<PushState> {
  if (!Device.isDevice || Constants.executionEnvironment === ExecutionEnvironment.StoreClient || Platform.OS === 'web') return 'unavailable';
  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('orders', {
        name: tr('الأوردرات'),
        importance: AndroidImportance.MAX,
        sound: 'default',
        vibrationPattern: [0, 400, 200, 400],
      });
    }
    if (!(await oneAtATime(() => allowPush(why, pressed)))) {
      logEvent('warn', 'push.denied');
      return 'off';
    }
    const projectId = Constants.expoConfig?.extra?.eas?.projectId as string | undefined;
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    const { error } = await getSupabase().rpc('register_push_token', { p_token: token });
    if (!error) {
      await savePushToken(token);
      logEvent('info', 'push.ready');
    }
    return error ? 'unavailable' : 'ready';
  } catch (e) {
    logError('push.failed', e, undefined, 'warn');
    return 'unavailable';
  }
}
