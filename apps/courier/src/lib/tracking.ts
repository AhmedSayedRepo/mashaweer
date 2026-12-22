import { type SendResult, createPointSender, getSupabase, logError, logEvent } from '@mashaweer/mobile';
import AsyncStorage from '@react-native-async-storage/async-storage';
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
 * With no network the points stay on the phone and go out later through save_my_locations.
 */
export const LOCATION_TASK = 'mashaweer-courier-location';
const POINTS_KEY = 'mashaweer-unsent-points';
/** Android can be a little early; a point just under the interval must not be thrown away. */
const MIN_SEND_MS = 13000;
let lastSent = 0;

/**
 * Carrying an order: every 15 seconds. Waiting for one: every minute, to save the battery.
 * No distance filter: a courier standing at the shop must still report, or the admin is told they vanished.
 */
function rate(carrying: boolean) {
  return {
    accuracy: carrying ? Location.Accuracy.High : Location.Accuracy.Balanced,
    timeInterval: carrying ? 15000 : 60000,
    distanceInterval: 0,
  };
}

/** A 4xx is the server's final answer, except the ones that pass with time. */
function sendResult(r: { error: unknown; status: number }): SendResult {
  if (!r.error) return 'ok';
  return r.status >= 400 && r.status < 500 && ![401, 408, 429].includes(r.status) ? 'refused' : 'offline';
}

const points = createPointSender({
  async user() {
    // In the background the access token may have expired; getSession refreshes it.
    const { data, error } = await getSupabase().auth.getSession();
    if (data.session) return data.session.user.id;
    if (error) return undefined;
    logEvent('warn', 'location.not_sent', 'signed out');
    return null;
  },
  sendLive: async (p) => sendResult(await getSupabase().rpc('update_my_location', { p_lng: p.lng, p_lat: p.lat })),
  sendLate: async (ps) => sendResult(await getSupabase().rpc('save_my_locations', { p_points: ps })),
  load: () => AsyncStorage.getItem(POINTS_KEY),
  save: (v) => (v === null ? AsyncStorage.removeItem(POINTS_KEY) : AsyncStorage.setItem(POINTS_KEY, v)),
});

async function send(pos: Location.LocationObject) {
  const now = Date.now();
  if (now - lastSent < MIN_SEND_MS) return;
  lastSent = now;
  await points.add({
    lat: pos.coords.latitude,
    lng: pos.coords.longitude,
    at: new Date(pos.timestamp).toISOString(),
  });
}

// Must be defined at module load (imported from the root layout), before any task fires.
TaskManager.defineTask<{ locations: Location.LocationObject[] }>(LOCATION_TASK, async ({ data, error }) => {
  if (error) logEvent('error', 'location.failed', error.message);
  if (error || !data?.locations?.length) return;
  await send(data.locations[data.locations.length - 1]);
});

let foregroundWatch: Location.LocationSubscription | null = null;
let watchCarrying = false;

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

function startBackground(carrying: boolean) {
  return Location.startLocationUpdatesAsync(LOCATION_TASK, {
    ...rate(carrying),
    pausesUpdatesAutomatically: false,
    foregroundService: {
      notificationTitle: 'مشاوير: إنت في الوردية',
      notificationBody: 'بنبعت مكانك للمحلات اللي معاك أوردراتها.',
      notificationColor: '#0A5677',
    },
  });
}

/** Call again when `carrying` changes: it moves a running tracker to the new rate. */
export async function startTracking(carrying: boolean): Promise<TrackingMode> {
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
      if (await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK)) {
        // Android may refuse a change while the app is in the background: it goes on at the old rate.
        await startBackground(carrying).catch((e) => logError('location.rate_failed', e, undefined, 'warn'));
        return 'background';
      }
      await startBackground(carrying);
      logEvent('info', 'location.started', 'background');
      return 'background';
    }
    logEvent('warn', 'location.no_background', `permission ${bg.status}`);
  } catch (e) {
    if (!expoGo) logError('location.background_failed', e);
    // Expo Go, or the system refused: fall through to foreground tracking.
  }

  if (!foregroundWatch || watchCarrying !== carrying) {
    if (!foregroundWatch) logEvent('info', 'location.started', 'foreground');
    foregroundWatch?.remove();
    watchCarrying = carrying;
    foregroundWatch = await Location.watchPositionAsync(
      rate(carrying),
      (pos) => {
        send(pos);
      },
    );
  }
  const now = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }).catch(() => null);
  if (now) {
    lastSent = 0;
    await send(now);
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
