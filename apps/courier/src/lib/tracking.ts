import { type SendResult, askSheet, createPointSender, createShiftWatch, getSupabase, logError, logEvent, oneAtATime, permissionStep } from '@mashaweer/mobile';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { useEffect, useState } from 'react';
import { Linking, Platform } from 'react-native';
import { tr } from '@mashaweer/shared';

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
const ASKED_KEY = 'mashaweer-background-asked';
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

const shift = createShiftWatch(async () => {
  const supabase = getSupabase();
  const id = (await supabase.auth.getSession()).data.session?.user.id;
  if (!id) return null;
  const courier = await supabase.from('couriers').select('is_available').eq('id', id).maybeSingle();
  if (courier.error || !courier.data) return null;
  if (courier.data.is_available) return { onShift: true, carrying: false };
  const board = await supabase.rpc('courier_board');
  if (board.error) return null;
  return { onShift: false, carrying: (board.data ?? []).some((o) => o.mine) };
});

type Position = { lat: number; lng: number };
let position: Position | null = null;
const watchers = new Set<(p: Position) => void>();

function moved(pos: Location.LocationObject) {
  position = { lat: pos.coords.latitude, lng: pos.coords.longitude };
  for (const w of watchers) w(position);
}

/** Where the courier is, for the map in their own hand. Comes from the running tracker, so it costs no battery. */
export function useMyPosition(): Position | null {
  const [p, setP] = useState(position);
  useEffect(() => {
    watchers.add(setP);
    // Until the tracker's next point: the last place the phone knows. Asks for no permission.
    if (!position) {
      Location.getLastKnownPositionAsync()
        .then((last) => last && !position && moved(last))
        .catch(() => {});
    }
    return () => {
      watchers.delete(setP);
    };
  }, []);
  return p;
}

async function send(pos: Location.LocationObject) {
  moved(pos);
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
  if (await shift.overIfDue()) {
    logEvent('info', 'location.stopped', 'shift ended elsewhere');
    await stopTracking();
  }
});

let foregroundWatch: Location.LocationSubscription | null = null;
let watchCarrying = false;

export type TrackingMode = 'background' | 'foreground' | 'denied';

/** Expo Go can't run background location at all, whatever the courier allows. */
export const canTrackInBackground = Constants.executionEnvironment !== ExecutionEnvironment.StoreClient && Platform.OS !== 'web';

/**
 * Google Play requires a clear notice in the app, before the system prompt, saying that the
 * location is collected in the background, why, and when. Always comes before the system prompt.
 */
function backgroundDisclosure(): Promise<boolean> {
  return askSheet({
    icon: 'map-marker-radius-outline',
    title: tr('مشاوير محتاج موقعك في الخلفية'),
    lines: [
      tr('وإنت في الوردية، مشاوير بياخد موقعك حتى لو التطبيق مقفول أو الشاشة مطفية، عشان يوصّلك الأوردرات القريبة. إدارة مشاوير بتشوف مكانك طول الوردية، والمحل والعميل بيشوفوه وإنت معاك الأوردر بتاعهم.'),
      tr('بنوقف أول ما تنهي الوردية ومفيش معاك أوردر، ومش بنستخدم الموقع في أي حاجة تانية.'),
      tr('في الشاشة الجاية اختار «السماح طول الوقت».'),
    ],
    ok: tr('موافق'),
  });
}

/** True when the location may be read all the time. Asks by itself once, then only when the courier presses the button. */
async function allowBackground(pressed: boolean): Promise<boolean> {
  const now = await Location.getBackgroundPermissionsAsync();
  const asked = !!(await AsyncStorage.getItem(ASKED_KEY).catch(() => null));
  const step = permissionStep({ granted: now.granted, canAskAgain: now.canAskAgain, asked, pressed });
  if (step === 'start') return true;
  if (step === 'wait') return false;
  const yes = await backgroundDisclosure();
  await AsyncStorage.setItem(ASKED_KEY, '1').catch(() => {});
  if (!yes) return false;
  if (step === 'ask') return (await Location.requestBackgroundPermissionsAsync()).granted;
  await Linking.openSettings();
  return false;
}

function startBackground(carrying: boolean) {
  return Location.startLocationUpdatesAsync(LOCATION_TASK, {
    ...rate(carrying),
    pausesUpdatesAutomatically: false,
    foregroundService: {
      notificationTitle: tr('مشاوير: إنت في الوردية'),
      notificationBody: tr('مكانك بيوصل لإدارة مشاوير، وللمحل والعميل وإنت معاك أوردر.'),
      notificationColor: '#0A5677',
    },
  });
}

/**
 * Whether tracking should be started again: the courier has since allowed more than the running tracker
 * uses (in the phone's settings), or it stopped itself for a shift that ended and is on again.
 */
export async function canTrackMore(mode: TrackingMode | null): Promise<boolean> {
  if (mode === 'denied') return (await Location.getForegroundPermissionsAsync()).granted;
  if (mode === 'background') return !(await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK)) && !(await shift.over());
  return mode === 'foreground' && canTrackInBackground && (await Location.getBackgroundPermissionsAsync()).granted;
}

/**
 * Call again when `carrying` changes: it moves a running tracker to the new rate.
 * `pressed`: the courier asked to allow the location all the time.
 */
export async function startTracking(carrying: boolean, pressed = false): Promise<TrackingMode> {
  const fg = await oneAtATime(() => Location.requestForegroundPermissionsAsync());
  if (fg.status !== 'granted') {
    logEvent('warn', 'location.denied', `permission ${fg.status}`);
    if (pressed && !fg.canAskAgain) await Linking.openSettings();
    return 'denied';
  }

  try {
    if (!canTrackInBackground) throw new Error('expo_go');
    if (await oneAtATime(() => allowBackground(pressed))) {
      foregroundWatch?.remove();
      foregroundWatch = null;
      if (await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK)) {
        // Android may refuse a change while the app is in the background: it goes on at the old rate.
        await startBackground(carrying).catch((e) => logError('location.rate_failed', e, undefined, 'warn'));
        return 'background';
      }
      await startBackground(carrying);
      logEvent('info', 'location.started', 'background');
      return 'background';
    }
    logEvent('warn', 'location.no_background', 'permission denied');
  } catch (e) {
    if (canTrackInBackground) logError('location.background_failed', e);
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
