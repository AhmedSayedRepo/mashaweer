import { tr } from '@mashaweer/shared';
import { selfUpdate } from '@mashaweer/self-update';
import { requireOptionalNativeModule } from 'expo';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Updates from 'expo-updates';
import { Linking, Platform } from 'react-native';
import { appName, logError, logEvent, pauseLog, resumeLog } from './log';
import { getSupabase } from './supabase';
import { nothingAtStake } from './updates';

/**
 * A newer APK than the installed one. An update over the air only carries JavaScript, so this is how a new
 * file reaches the phone: downloaded by itself, and installed by itself when the person leaves the app.
 * An APK built before packages/self-update gets this in an update and offers the file in the browser.
 */
export type NewApk = { version: string; build: number; url: string };

export type ApkStep =
  /** This app cannot install: the file is downloaded and opened in the browser. */
  | 'browser'
  /** The phone's "install unknown apps" is still off for this app. */
  | 'allow'
  /** Not downloaded yet. */
  | 'get'
  | 'downloading'
  | 'ready'
  /** Android is asking the person. */
  | 'asked'
  | 'installing'
  | 'failed';

export type ApkState = { apk: NewApk; step: ApkStep };

type Row = NewApk & { app: string };

const LOOK_AGAIN_MS = 10 * 60_000;
/** The names in app_releases, by the name the app logs itself as. */
const RELEASE_NAMES: Record<string, string> = { shop: 'shop', courier: 'courier', admin_mobile: 'admin-mobile' };

let state: ApkState | null = null;
let lookedAt: number | null = null;
/** They pressed, and were sent to the phone's settings first. */
let wanted = false;
/** The build that was already fetched without being asked, so a bad network is not paid for again and again. */
let fetched = 0;
/** This phone asks before every install: then it is not tried while nobody is looking. */
let asks = false;
const listeners = new Set<() => void>();

export const apkState = () => state;

export function subscribeApk(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

function show(next: ApkState | null) {
  state = next;
  listeners.forEach((l) => l());
}

const step = (to: ApkStep) => {
  if (state) show({ ...state, step: to });
};

/** The build number of the installed file. Null where there is nothing to update this way. */
function installedBuild(): number | null {
  if (Platform.OS !== 'android' || __DEV__ || Constants.executionEnvironment === ExecutionEnvironment.StoreClient) return null;
  // A store's file is updated by the store.
  if (Updates.channel === 'production') return null;
  const build = Number(requireOptionalNativeModule<{ nativeBuildVersion: string | null }>('ExpoApplication')?.nativeBuildVersion);
  return Number.isInteger(build) && build > 0 ? build : null;
}

/** The release of this app, when it is newer than the installed build. */
export function newerApk(rows: Row[], app: string | null, installed: number): NewApk | null {
  const row = rows.find((r) => r.app === RELEASE_NAMES[app ?? '']);
  return row && row.build > installed ? { version: row.version, build: row.build, url: row.url } : null;
}

async function look() {
  if (state?.step === 'downloading' || state?.step === 'installing') return;
  const installed = installedBuild();
  if (installed === null || (lookedAt !== null && Date.now() - lookedAt < LOOK_AGAIN_MS)) return;
  lookedAt = Date.now();
  try {
    const { data, error } = await getSupabase().rpc('latest_apps');
    if (error) throw error;
    const rows = data ?? [];
    // The admin app's release is only told to a signed-in admin: ask again soon, not in ten minutes.
    if (!rows.some((r) => r.app === RELEASE_NAMES[appName() ?? ''])) lookedAt = null;
    const apk = newerApk(rows, appName(), installed);
    if (apk && apk.build !== state?.apk.build) show({ apk, step: 'get' });
  } catch {
    // No network: look again the next time.
    lookedAt = null;
  }
}

async function download(): Promise<boolean> {
  if (!state || !selfUpdate) return false;
  const { apk } = state;
  fetched = apk.build;
  step('downloading');
  try {
    await selfUpdate.download(apk.url, apk.build);
    step('ready');
    return true;
  } catch (e) {
    logError('error.update', e);
    step('get');
    return false;
  }
}

async function install(interactive: boolean) {
  if (!state || !selfUpdate) return;
  const { apk } = state;
  step('installing');
  logEvent('info', 'app.apk_update', '', { build: apk.build, by_press: interactive });
  // Android closes the app to replace it: that is not a crash.
  await pauseLog();
  try {
    const result = await selfUpdate.install(interactive, tr('مشاوير اتحدّث'), tr('دوس هنا وافتح نسخة {0}.', apk.version));
    if (result === 'done') return;
    resumeLog();
    if (result === 'needs_user') asks = true;
    step(result === 'asked' ? 'asked' : result === 'needs_user' ? 'ready' : 'failed');
  } catch (e) {
    resumeLog();
    logError('error.update', e);
    step('failed');
  }
}

/** While the app is open: looks, and fetches the file so that it is ready. */
export async function checkApk(): Promise<void> {
  await look();
  if (!state || state.step === 'downloading' || state.step === 'installing') return;
  const phone = selfUpdate?.state();
  if (!phone?.supported) return step('browser');
  if (!phone.allowed) return step('allow');
  if (state.step === 'asked') return step('ready');
  if (state.step === 'failed' || state.step === 'ready') return;
  if (state.step === 'allow') step('get');
  if (fetched !== state.apk.build && (await download()) && wanted) {
    wanted = false;
    await install(true);
  }
}

/** The button on the bar. */
export async function pressApk(): Promise<void> {
  if (!state) return;
  switch (state.step) {
    case 'browser':
    case 'failed':
      // The browser's way works on any phone.
      await Linking.openURL(state.apk.url).catch((e) => logError('error.update', e));
      return;
    case 'allow':
      wanted = true;
      selfUpdate?.openSettings();
      return;
    case 'get':
      if (await download()) await install(true);
      else step('failed');
      return;
    case 'ready':
      await install(true);
  }
}

/** The person left the app: replacing it now is not seen, unless a screen has something to lose. */
export async function leaveApk(): Promise<void> {
  if (state?.step === 'ready' && !asks && nothingAtStake() && selfUpdate?.state().allowed) await install(false);
}
