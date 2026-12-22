import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Updates from 'expo-updates';
import { logError, pauseLog, resumeLog } from './log';

const LOOK_AGAIN_MS = 10 * 60_000;

let lookedAt: number | null = null;

/** Expo Go and development always run what they were opened with; asking there only throws. */
function canUpdate() {
  return Updates.isEnabled && !__DEV__ && Constants.executionEnvironment !== ExecutionEnvironment.StoreClient;
}

/**
 * Downloads a newer version if there is one. The app itself only looks when it starts, and a phone
 * can keep it open for days. It is not started here: see startUpdate.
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
