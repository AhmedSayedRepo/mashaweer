import { getSupabase, logError, logEvent } from '@mashaweer/mobile';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { Alert } from 'react-native';

/**
 * Sends the courier's position to update_my_location while they are on shift.
 *
 * In a real build it runs as an Android foreground service, so it keeps going with the screen
 * off. Expo Go can't run background location, so there it falls back to watching the position
 * while the app is open. The server keeps the last position and a trail for orders in progress.
 */
export const LOCATION_TASK = 'mashaweer-courier-location';
const MIN_SEND_MS = 15000;
let lastSent = 0;

async function send(coords: { latitude: number; longitude: number }) {
  const now = Date.now();
  if (now - lastSent < MIN_SEND_MS) return;
  lastSent = now;
  const supabase = getSupabase();
  // In the background the access token may have expired; getSession refreshes it.
  const { data } = await supabase.auth.getSession();
  if (!data.session) {
    logEvent('warn', 'location.not_sent', 'signed out');
    return;
  }
  await supabase.rpc('update_my_location', { p_lng: coords.longitude, p_lat: coords.latitude });
}

// Must be defined at module load (imported from the root layout), before any task fires.
TaskManager.defineTask<{ locations: Location.LocationObject[] }>(LOCATION_TASK, async ({ data, error }) => {
  if (error) logEvent('error', 'location.failed', error.message);
  if (error || !data?.locations?.length) return;
  await send(data.locations[data.locations.length - 1].coords);
});

let foregroundWatch: Location.LocationSubscription | null = null;

export type TrackingMode = 'background' | 'foreground' | 'denied';

/**
 * Google Play requires a clear notice in the app, before the system prompt, saying that the
 * location is collected in the background, why, and when. Shown only when the system would ask.
 */
function backgroundDisclosure(): Promise<boolean> {
  return new Promise((resolve) => {
    Alert.alert(
      'مشاوير محتاج موقعك في الخلفية',
      'وإنت في الوردية، مشاوير بياخد موقعك حتى لو التطبيق مقفول أو الشاشة مطفية، عشان يوصّلك الأوردرات القريبة ' +
        'ويوري المحل والعميل مكان الأوردر. بنوقف أول ما تقفل الوردية، ومش بنستخدم الموقع في أي حاجة تانية.\n\n' +
        'في الشاشة الجاية اختار "السماح طول الوقت".',
      [
        { text: 'مش دلوقتي', style: 'cancel', onPress: () => resolve(false) },
        { text: 'موافق', onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}

export async function startTracking(): Promise<TrackingMode> {
  const fg = await Location.requestForegroundPermissionsAsync();
  if (fg.status !== 'granted') {
    logEvent('warn', 'location.denied', `permission ${fg.status}`);
    return 'denied';
  }

  // Expo Go can't run background location at all: skip straight to foreground tracking.
  const expoGo = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
  try {
    if (expoGo) throw new Error('expo_go');
    let bg = await Location.getBackgroundPermissionsAsync();
    if (bg.status !== 'granted' && bg.canAskAgain && (await backgroundDisclosure())) {
      bg = await Location.requestBackgroundPermissionsAsync();
    }
    if (bg.status === 'granted') {
      if (!(await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK))) {
        await Location.startLocationUpdatesAsync(LOCATION_TASK, {
          accuracy: Location.Accuracy.High,
          timeInterval: MIN_SEND_MS,
          distanceInterval: 30,
          pausesUpdatesAutomatically: false,
          foregroundService: {
            notificationTitle: 'مشاوير: إنت في الوردية',
            notificationBody: 'بنبعت مكانك للمحلات اللي معاك أوردراتها.',
            notificationColor: '#0A5677',
          },
        });
      }
      logEvent('info', 'location.started', 'background');
      return 'background';
    }
    logEvent('warn', 'location.no_background', `permission ${bg.status}`);
  } catch (e) {
    if (!expoGo) logError('location.background_failed', e);
    // Expo Go, or the system refused: fall through to foreground tracking.
  }

  if (!foregroundWatch) {
    logEvent('info', 'location.started', 'foreground');
    foregroundWatch = await Location.watchPositionAsync(
      { accuracy: Location.Accuracy.High, timeInterval: MIN_SEND_MS, distanceInterval: 30 },
      (pos) => {
        send(pos.coords);
      },
    );
  }
  const now = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }).catch(() => null);
  if (now) {
    lastSent = 0;
    await send(now.coords);
  }
  return 'foreground';
}

export async function stopTracking() {
  foregroundWatch?.remove();
  foregroundWatch = null;
  try {
    if (await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK)) {
      await Location.stopLocationUpdatesAsync(LOCATION_TASK);
    }
  } catch {
    // Not started (Expo Go).
  }
}
