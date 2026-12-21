import { getSupabase } from '@mashaweer/mobile';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';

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
  if (!data.session) return;
  await supabase.rpc('update_my_location', { p_lng: coords.longitude, p_lat: coords.latitude });
}

// Must be defined at module load (imported from the root layout), before any task fires.
TaskManager.defineTask<{ locations: Location.LocationObject[] }>(LOCATION_TASK, async ({ data, error }) => {
  if (error || !data?.locations?.length) return;
  await send(data.locations[data.locations.length - 1].coords);
});

let foregroundWatch: Location.LocationSubscription | null = null;

export type TrackingMode = 'background' | 'foreground' | 'denied';

export async function startTracking(): Promise<TrackingMode> {
  const fg = await Location.requestForegroundPermissionsAsync();
  if (fg.status !== 'granted') return 'denied';

  try {
    const bg = await Location.requestBackgroundPermissionsAsync();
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
      return 'background';
    }
  } catch {
    // Expo Go, or the system refused: fall through to foreground tracking.
  }

  if (!foregroundWatch) {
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
