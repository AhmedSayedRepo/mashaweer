import AsyncStorage from '@react-native-async-storage/async-storage';
import { crashLog, type NativeExit } from '@mashaweer/crash-log';
import {
  describeError,
  redact,
  redactData,
  supportCode,
  type LogApp,
  type LogData,
  type LogEvent,
  type LogLevel,
  type RequestLog,
} from '@mashaweer/shared';
import { requireOptionalNativeModule } from 'expo';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Updates from 'expo-updates';
import { AppState, Platform } from 'react-native';

/**
 * The apps' log. Events are queued on the phone (so they survive being offline or a crash) and
 * sent in batches to log_events. Routine things (refreshing a list) are only kept as "steps":
 * the last few are attached to the next problem, so its cause can be followed.
 */
type Step = { at: string; what: string };
/** `user`: whose event it is. Left out when nobody was signed in, or it was not known yet. */
type Queued = LogEvent & { user?: string | null };
type Saved = {
  queue: Queued[];
  last: { session: string; screen: string; active: boolean; steps: Step[]; user?: string | null };
};
/** Sends a batch; true when it is dealt with (saved, or refused for good) and can be forgotten. */
type Sender = (context: LogData, events: LogEvent[]) => Promise<boolean>;

const STATE_KEY = 'mashaweer-log';
const INSTALL_KEY = 'mashaweer-install';
const EXIT_KEY = 'mashaweer-log-exit';
const MAX_QUEUE = 300;
const MAX_STEPS = 25;
const BATCH = 50;
const FLUSH_MS = 15_000;
const REPEAT_MS = 60_000;

const newId = () => `${Date.now().toString(16)}-${Math.random().toString(16).slice(2, 10)}`;
// Random part first, so the short support code differs between sessions.
const newSession = () => `${Math.random().toString(16).slice(2, 10).padEnd(8, '0')}-${Date.now().toString(16)}`;
let session = newSession();
/** The signed-in account's id, null when signed out, undefined until the app knows. */
let user: string | null | undefined;

let app: LogApp | null = null;
let install = '';
let screen = '';
let active = AppState.currentState === 'active';
let steps: Step[] = [];
let queue: Queued[] = [];
/** False until the previous run's state has been read; saving before that would wipe it. */
let restored = false;
let sender: Sender | null = null;
let sending = false;
let flushTimer: ReturnType<typeof setTimeout> | null = null;
let saveTimer: ReturnType<typeof setTimeout> | null = null;
const recent = new Map<string, { at: number; repeated: number }>();

function saveNow(): Promise<void> {
  const state: Saved = { queue, last: { session, screen, active, steps, user } };
  return AsyncStorage.setItem(STATE_KEY, JSON.stringify(state)).catch(() => {});
}

function save() {
  if (saveTimer || !restored) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    saveNow();
  }, 100);
}

/** Remembers a small thing that happened, to explain the next problem. */
export function logStep(what: string) {
  steps = [...steps.slice(1 - MAX_STEPS), { at: new Date().toISOString(), what: redact(what).slice(0, 200) }];
  try {
    crashLog?.setContext(JSON.stringify({ session, screen, steps }));
  } catch {
    // The native side is optional.
  }
  save();
}

function push(event: Queued) {
  queue.push('user' in event || !user ? event : { ...event, user });
  // Offline for long: drop the oldest ordinary events first and keep the problems.
  if (queue.length > MAX_QUEUE) {
    const i = queue.findIndex((e) => e.level === 'info');
    queue.splice(i === -1 ? 0 : i, 1);
  }
  save();
  scheduleFlush(event.level === 'info' ? FLUSH_MS : 1000);
}

/** Logs one event. Don't pass names, phones or addresses: pass ids. */
export function logEvent(level: LogLevel, event: string, message = '', data?: LogData) {
  try {
    const text = redact(message).slice(0, 1000);
    const extra = (data ? redactData(data) : {}) as LogData;
    if (level !== 'info') {
      // The same problem over and over (a poll while offline) is sent once a minute with a count.
      const key = `${event}|${text}`;
      const seen = recent.get(key);
      if (seen && Date.now() - seen.at < REPEAT_MS) {
        seen.repeated++;
        return;
      }
      if (seen?.repeated) extra.repeated = seen.repeated;
      recent.set(key, { at: Date.now(), repeated: 0 });
      extra.steps = steps;
    }
    push({ at: new Date().toISOString(), level, event, message: text, screen, data: extra });
    logStep(`${event}${text ? `: ${text}` : ''}`);
  } catch {
    // Logging never breaks the app.
  }
}

/** Logs something that was caught or thrown. */
export function logError(event: string, error: unknown, data?: LogData, level: LogLevel = 'error') {
  const { message, stack } = describeError(error);
  logEvent(level, event, message, { ...data, ...(stack ? { stack } : {}) });
}

export function logRequest(r: RequestLog) {
  if (r.routine) logStep(`${r.event} ${String(r.data.ms)}ms`);
  else logEvent(r.level, r.event, r.message, r.data);
}

/** Wraps a press handler so the press is logged. `label` must be fixed text, never a person's name. */
export function logged<A extends unknown[]>(label: string, onPress: (...args: A) => void): (...args: A) => void {
  return (...args) => {
    logEvent('info', 'tap', label);
    onPress(...args);
  };
}

export function setLogScreen(name: string, path: string) {
  if (name === screen) return;
  screen = name;
  logEvent('info', 'screen', name, path === name ? undefined : { path });
}

/** The code the error screen shows; the dashboard finds the session by it. */
export function logCode() {
  return supportCode(session);
}

function scheduleFlush(ms: number) {
  if (flushTimer) {
    if (ms >= FLUSH_MS) return;
    clearTimeout(flushTimer);
  }
  flushTimer = setTimeout(() => {
    flushTimer = null;
    flushLog();
  }, ms);
}

/**
 * The server writes each event under the account that sends it. So one account's events wait while
 * another is signed in, and go out when it is back, or under nobody's name when nobody is signed in.
 */
const canSend = (e: Queued) => !e.user || e.user === user || user === null;

/** Someone signed in or out. Another account's run of the app is a session of its own in the log. */
export function setLogUser(id: string | null) {
  if (id === user) return;
  if (user) {
    for (const e of queue) e.session ??= session;
    session = newSession();
    steps = [];
    recent.clear();
  }
  user = id;
  save();
  if (queue.some(canSend)) scheduleFlush(1000);
}

export async function flushLog() {
  if (!app || !sender || !restored || sending) return;
  const batch = queue.filter(canSend).slice(0, BATCH);
  if (batch.length === 0) return;
  sending = true;
  const events = batch.map(({ user: owner, ...e }) => (owner && owner !== user ? { ...e, data: { ...e.data, account: owner } } : e));
  let ok = false;
  try {
    ok = await sender({ app, session, install, version: appVersion(), device: device() }, events);
  } catch {
    ok = false;
  }
  sending = false;
  if (ok) {
    queue = queue.filter((e) => !batch.includes(e));
    save();
  }
  if (queue.some(canSend)) scheduleFlush(ok ? 500 : FLUSH_MS);
}

/** "1.0.0 · 01a29d5a": the installed version and the update it is running. */
/** The app that startAppLog named; null before that. */
export function appName() {
  return app;
}

export function appVersion() {
  const update = Updates.updateId ? ` · ${Updates.updateId.slice(0, 8)}` : '';
  // The installed file's own number: an update over the air carries app.json's, without the build.
  // In Expo Go the installed file is Expo Go itself.
  const installed =
    Constants.executionEnvironment === ExecutionEnvironment.StoreClient
      ? null
      : requireOptionalNativeModule<{ nativeApplicationVersion: string | null }>('ExpoApplication')?.nativeApplicationVersion;
  return `${installed ?? Constants.expoConfig?.version ?? '?'}${update}`;
}

function device() {
  if (Platform.OS !== 'android') return `${Platform.OS} ${Platform.Version ?? ''}`.trim();
  const { Brand, Model, Release } = Platform.constants;
  return `${Brand} ${Model} · Android ${Release}`;
}

/** ApplicationExitInfo reasons that mean something went wrong. */
const BAD_EXITS: Record<number, { event: string; message: string; level: LogLevel }> = {
  3: { event: 'exit.low_memory', message: 'Android closed the app: low memory', level: 'warn' },
  4: { event: 'crash.native', message: 'App crashed', level: 'fatal' },
  5: { event: 'crash.native', message: 'App crashed in native code', level: 'fatal' },
  6: { event: 'crash.not_responding', message: 'App stopped responding (ANR)', level: 'fatal' },
  7: { event: 'crash.native', message: 'App failed to start', level: 'fatal' },
  9: { event: 'exit.resources', message: 'Android closed the app: too much battery or CPU', level: 'warn' },
};

/** Reports how the previous run ended, when it ended badly. */
async function reportLastRun(last: Saved['last'] | undefined) {
  const base = { level: 'fatal' as LogLevel, session: last?.session, screen: last?.screen, user: last?.user };
  let crash: string | null = null;
  let exit: NativeExit | null = null;
  if (crashLog) {
    crash = await crashLog.takeCrash().catch(() => null);
    exit = await crashLog.lastExit().catch(() => null);
    if (exit) {
      const seen = await AsyncStorage.getItem(EXIT_KEY);
      if (seen === String(exit.at)) exit = null;
      else await AsyncStorage.setItem(EXIT_KEY, String(exit.at));
    }
  }

  if (crash) {
    const c = JSON.parse(crash) as { at: number; thread: string; message: string; stack: string; context: string };
    let context: Partial<Saved['last']> = {};
    try {
      context = JSON.parse(c.context);
    } catch {
      // The crash came before JavaScript said what it was doing.
    }
    push({
      ...base,
      at: new Date(c.at).toISOString(),
      session: context.session ?? base.session,
      screen: context.screen ?? base.screen,
      event: 'crash.native',
      message: redact(c.message),
      data: redactData({ stack: c.stack, thread: c.thread, steps: context.steps ?? last?.steps ?? [] }) as LogData,
    });
    return;
  }

  const bad = exit ? BAD_EXITS[exit.reason] : undefined;
  if (exit && bad) {
    push({
      ...base,
      ...bad,
      at: new Date(exit.at).toISOString(),
      data: redactData({ reason: exit.reason, description: exit.description, stack: exit.trace, foreground: exit.foreground, steps: last?.steps ?? [] }) as LogData,
    });
    return;
  }

  // Expo Go switches projects without putting the app in the background first.
  const expoGo = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
  // Without the native side, all we know is that the last run ended while the app was on screen.
  // Leaving an app always puts it in the background first, so that is nearly always a crash.
  if (!crashLog && last?.active && !__DEV__ && !expoGo) {
    push({
      ...base,
      at: last.steps.at(-1)?.at ?? new Date().toISOString(),
      event: 'crash.unknown',
      message: `App closed suddenly on ${last.screen || 'start'}`,
      data: { steps: last.steps },
    });
  }
}

async function restore() {
  try {
    const raw = await AsyncStorage.getItem(STATE_KEY);
    const saved = raw ? (JSON.parse(raw) as Saved) : null;
    if (saved?.queue?.length) {
      // Unsent events of the previous run keep their own session.
      const old = saved.queue.map((e) => ({ ...e, session: e.session ?? saved.last?.session }));
      queue = [...old, ...queue].slice(-MAX_QUEUE);
    }
    install = (await AsyncStorage.getItem(INSTALL_KEY)) ?? '';
    if (!install) {
      install = newId();
      await AsyncStorage.setItem(INSTALL_KEY, install);
    }
    await reportLastRun(saved?.last);
  } catch {
    // Unreadable state: start clean.
  }
  restored = true;
  save();
  if (queue.length) scheduleFlush(1000);
}

type HermesTracker = {
  HermesInternal?: {
    enablePromiseRejectionTracker?: (o: { allRejections: boolean; onUnhandled: (id: number, error: unknown) => void }) => void;
  };
  ErrorUtils?: {
    getGlobalHandler(): (error: unknown, isFatal?: boolean) => void;
    setGlobalHandler(h: (error: unknown, isFatal?: boolean) => void): void;
  };
};

/** Before a restart on purpose: saves everything, and the next launch won't take it for a crash. */
export async function pauseLog() {
  active = false;
  if (restored) await saveNow();
}

/** The restart did not happen. */
export function resumeLog() {
  active = AppState.currentState === 'active';
  save();
}

/** Call once, at the top of the app's root layout. */
export function startLog(name: LogApp, send: Sender) {
  if (app) return;
  app = name;
  sender = send;
  restore();
  logEvent('info', 'app.start', active ? '' : 'in background', { updateId: Updates.updateId ?? undefined, native: !!crashLog });

  const g = globalThis as HermesTracker;
  const previous = g.ErrorUtils?.getGlobalHandler();
  g.ErrorUtils?.setGlobalHandler((error, isFatal) => {
    logError('crash.js', error, undefined, isFatal ? 'fatal' : 'error');
    // The app is about to close: don't wait for the timer.
    if (isFatal && restored) saveNow();
    previous?.(error, isFatal);
  });
  // In development React Native already shows these on screen.
  if (!__DEV__) {
    g.HermesInternal?.enablePromiseRejectionTracker?.({
      allRejections: true,
      onUnhandled: (_id, error) => logError('error.promise', error),
    });
  }

  AppState.addEventListener('change', (state) => {
    const now = state === 'active';
    if (now === active) return;
    active = now;
    logEvent('info', now ? 'app.open' : 'app.background');
    if (now) return;
    // Android stops JS timers in the background: save now, or the next launch would still see this
    // run as on screen and report a crash that never happened.
    if (restored) saveNow();
    flushLog();
  });
}
