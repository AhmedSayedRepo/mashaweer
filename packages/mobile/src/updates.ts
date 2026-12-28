import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Updates from 'expo-updates';
import { useEffect } from 'react';
import { logError, pauseLog, resumeLog } from './log';

const LOOK_AGAIN_MS = 10 * 60_000;

let lookedAt: number | null = null;

/** Expo Go and development always run what they were opened with; asking there only throws. */
function canUpdate() {
  return Updates.isEnabled && !__DEV__ && Constants.executionEnvironment !== ExecutionEnvironment.StoreClient;
}

/**
 * Downloads a newer version if there is one. The app itself only looks when it starts, and a phone
 * can keep it open for days. It is not started here.
 */
export async function lookForUpdate(): Promise<void> {
  if (!canUpdate() || (lookedAt !== null && Date.now() - lookedAt < LOOK_AGAIN_MS)) return;
  lookedAt = Date.now();
  try {
    const { isAvailable } = await Updates.checkForUpdateAsync();
    if (isAvailable) await Updates.fetchUpdateAsync();
  } catch {
    // No network: look again the next time the app is opened.
    lookedAt = null;
  }
}

/** Restarts the app into the downloaded version. False when it could not. */
export async function startUpdate(): Promise<boolean> {
  try {
    await pauseLog();
    await Updates.reloadAsync();
    return true;
  } catch (e) {
    resumeLog();
    logError('error.update', e);
    return false;
  }
}

const TRIED_KEY = 'mashaweer-update-tried';
/** Time for the first screen to appear and say that it is busy. */
const SETTLE_MS = 2000;
/** After this the person is in the middle of something: the bar offers the version instead. */
const OPENING_MS = 20_000;
const AWAY_MS = 2 * 60_000;

let openedAt = Date.now();
let holds = 0;
let starting = false;

/** The app was just opened, or came back after a while. */
export function markOpened() {
  openedAt = Date.now();
}

/** Short trips (copying an address from WhatsApp, taking a photo) are not a new opening. */
export function cameBack(awayMs: number) {
  return awayMs >= AWAY_MS;
}

/** Keeps the app from restarting by itself until the returned function is called. */
export function holdUpdate() {
  let held = true;
  holds++;
  return () => {
    if (held) holds--;
    held = false;
  };
}

/** False while a screen holds the app (useHoldUpdate) or a restart is already under way. */
export const nothingAtStake = () => holds === 0 && !starting;

/** Holds the app while something outside it is open, like the camera or the file list. */
export async function whileHeld<T>(run: () => Promise<T>): Promise<T> {
  const release = holdUpdate();
  try {
    return await run();
  } finally {
    release();
  }
}

/** For a screen with something to lose: a form, a delivery, an upload. */
export function useHoldUpdate(on = true) {
  useEffect(() => (on ? holdUpdate() : undefined), [on]);
}

/** Starts the downloaded version by itself, only while the app is being opened and nothing is at stake. */
export async function startUpdateIfFree(updateId: string): Promise<void> {
  const free = () => {
    const age = Date.now() - openedAt;
    return holds === 0 && age >= SETTLE_MS && age <= OPENING_MS;
  };
  if (starting || !free()) return;
  starting = true;
  try {
    if ((await AsyncStorage.getItem(TRIED_KEY)) === updateId) return;
    await AsyncStorage.setItem(TRIED_KEY, updateId);
    if (free()) await startUpdate();
  } catch {
    // Storage failed: the bar is still there.
  } finally {
    starting = false;
  }
}

/**
 * Restarts because the person asked for something that needs it, like another look. It does not wait
 * for a shift to end: they are the one pressing, as on the update bar. False when it could not.
 */
export async function restartOnRequest(): Promise<boolean> {
  return canUpdate() ? startUpdate() : false;
}

/** Restarts to put on the day or night look, only when nothing on screen would be lost. False when it did not. */
export async function restartIfFree(): Promise<boolean> {
  return holds === 0 && !starting && canUpdate() ? startUpdate() : false;
}
