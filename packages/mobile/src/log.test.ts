import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { LogEvent } from '@mashaweer/shared';

const store = new Map<string, string>();
const native = { current: null as null | Record<string, unknown> };
const installed = { version: null as null | string };
const appState = { listeners: [] as ((s: string) => void)[] };

vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: async (k: string) => store.get(k) ?? null,
    setItem: async (k: string, v: string) => void store.set(k, v),
  },
}));
vi.mock('@mashaweer/crash-log', () => ({
  get crashLog() {
    return native.current;
  },
}));
vi.mock('expo', () => ({
  requireOptionalNativeModule: () => (installed.version ? { nativeApplicationVersion: installed.version } : null),
}));
vi.mock('expo-constants', () => ({
  default: { expoConfig: { version: '1.0.0' }, executionEnvironment: 'bare' },
  ExecutionEnvironment: { StoreClient: 'storeClient' },
}));
vi.mock('expo-updates', () => ({ updateId: null }));
vi.mock('react-native', () => ({
  AppState: { currentState: 'active', addEventListener: (_: string, l: (s: string) => void) => appState.listeners.push(l) },
  Platform: { OS: 'android', constants: { Brand: 'samsung', Model: 'A15', Release: '15' } },
}));

/** Starts the app's log as a fresh launch would, with a server that can be offline. */
async function launch(online = true) {
  vi.resetModules();
  appState.listeners = [];
  const sent: LogEvent[] = [];
  const net = { online };
  const contexts: Record<string, unknown>[] = [];
  const log = await import('./log');
  log.startLog('shop', async (context, events) => {
    if (!net.online) return false;
    contexts.push(context);
    sent.push(...(JSON.parse(JSON.stringify(events)) as LogEvent[]));
    return true;
  });
  await vi.advanceTimersByTimeAsync(1500);
  return { log, sent, net, contexts, wait: (ms: number) => vi.advanceTimersByTimeAsync(ms) };
}

beforeEach(() => {
  store.clear();
  native.current = null;
  installed.version = null;
  vi.useFakeTimers();
  vi.stubGlobal('__DEV__', false);
});

describe('sending', () => {
  it('says the version of the installed file when the phone knows it', async () => {
    installed.version = '1.0.15';
    const { log } = await launch();
    expect(log.appVersion()).toBe('1.0.15');
  });

  it('sends events with who, where and which version', async () => {
    const { log, sent, contexts, wait } = await launch();
    log.setLogScreen('/request', '/request');
    log.logEvent('error', 'api.request_courier', 'boom for 01000000000');
    await wait(1500);
    expect(contexts[0]).toMatchObject({ app: 'shop', version: '1.0.0', device: 'samsung A15 · Android 15' });
    const e = sent.find((x) => x.level === 'error');
    expect(e).toMatchObject({ event: 'api.request_courier', message: 'boom for <phone>', screen: '/request' });
    expect((e?.data?.steps as { what: string }[]).map((s) => s.what)).toContain('screen: /request');
  });

  it('keeps events while offline and sends them once, later', async () => {
    const { log, sent, net, wait } = await launch(false);
    log.logEvent('info', 'tap', 'x');
    await wait(60_000);
    expect(sent).toEqual([]);
    net.online = true;
    await wait(20_000);
    expect(sent.filter((e) => e.event === 'tap')).toHaveLength(1);
    await wait(60_000);
    expect(sent.filter((e) => e.event === 'tap')).toHaveLength(1);
  });

  it('counts a repeating problem instead of flooding', async () => {
    const { log, sent, wait } = await launch();
    for (let i = 0; i < 5; i++) log.logEvent('warn', 'api.shop_board', 'network: failed');
    await wait(61_000);
    log.logEvent('warn', 'api.shop_board', 'network: failed');
    await wait(2000);
    const all = sent.filter((e) => e.event === 'api.shop_board');
    expect(all).toHaveLength(2);
    expect(all[1]?.data?.repeated).toBe(4);
  });

  it('drops ordinary events before problems when the queue is full', async () => {
    const { log, sent, net, wait } = await launch(false);
    log.logEvent('error', 'important', 'first');
    for (let i = 0; i < 400; i++) log.logEvent('info', 'tap', String(i));
    net.online = true;
    await wait(60_000);
    expect(sent.some((e) => e.event === 'important')).toBe(true);
    expect(sent.length).toBeLessThanOrEqual(300);
  });
});

describe('more than one account on a phone', () => {
  it('never sends the events of one account under another', async () => {
    const { log, sent, contexts, net, wait } = await launch();
    log.setLogUser('a');
    const before = contexts.at(-1)?.session;
    await wait(20_000);
    net.online = false;
    log.logEvent('info', 'tap', 'by a');
    log.setLogUser(null);
    log.setLogUser('b');
    log.logEvent('info', 'tap', 'by b');
    net.online = true;
    await wait(60_000);
    expect(sent.filter((e) => e.event === 'tap').map((e) => e.message)).toEqual(['by b']);
    // Another account's run is another session.
    expect(contexts.at(-1)?.session).not.toBe(before);

    log.setLogUser(null);
    log.setLogUser('a');
    await wait(20_000);
    const late = sent.filter((e) => e.event === 'tap')[1];
    expect(late).toMatchObject({ message: 'by a', session: before });
    expect(late).not.toHaveProperty('user');
  });

  it('says whose events they are when they go out with nobody signed in', async () => {
    const { log, sent, wait } = await launch();
    log.setLogUser('a');
    log.logEvent('info', 'tap', 'by a');
    log.setLogUser(null);
    await wait(20_000);
    expect(sent.find((e) => e.event === 'tap')?.data).toEqual({ account: 'a' });
  });

  it('keeps whose they are through a restart', async () => {
    const first = await launch(false);
    first.log.setLogUser('a');
    first.log.logEvent('info', 'tap', 'by a');
    await first.wait(500);
    const second = await launch();
    second.log.setLogUser('b');
    await second.wait(60_000);
    expect(second.sent.some((e) => e.event === 'tap')).toBe(false);
  });
});

describe('after a crash', () => {
  it('reports a run that ended while the app was open, under its own session', async () => {
    const first = await launch(false);
    first.log.setLogScreen('/track/[id]', '/track/1');
    await first.wait(500);
    const second = await launch();
    const crash = second.sent.find((e) => e.event === 'crash.unknown');
    expect(crash).toMatchObject({ level: 'fatal', screen: '/track/[id]' });
    expect(crash?.session).toBeTruthy();
    expect(crash?.session).not.toBe(second.contexts[0]?.session);
    // Events the first run never managed to send arrive too.
    expect(second.sent.filter((e) => e.event === 'screen' && e.session === crash?.session)).toHaveLength(1);
  });

  it('says nothing when the user left the app normally', async () => {
    const first = await launch();
    appState.listeners.forEach((l) => l('background'));
    await first.wait(500);
    const second = await launch();
    expect(second.sent.some((e) => e.level === 'fatal')).toBe(false);
  });

  it('says nothing when Android freezes the timers as soon as the app leaves the screen', async () => {
    await launch();
    appState.listeners.forEach((l) => l('background'));
    vi.clearAllTimers(); // Android stops JS timers in the background, then removes the process.
    const second = await launch();
    expect(second.sent.some((e) => e.level === 'fatal')).toBe(false);
  });

  it('uses the native crash report when there is one', async () => {
    const crash = JSON.stringify({
      at: Date.now() - 5000,
      thread: 'main',
      message: 'java.lang.IllegalStateException: API key not found',
      stack: 'at com.google.maps',
      context: JSON.stringify({ session: 'old', screen: '/track/[id]', steps: [{ at: '', what: 'tap: الطيار فين؟' }] }),
    });
    native.current = { setContext: () => {}, takeCrash: async () => crash, lastExit: async () => ({ at: 1, reason: 4 }) };
    const { sent } = await launch();
    const fatal = sent.filter((e) => e.level === 'fatal');
    expect(fatal).toHaveLength(1);
    expect(fatal[0]).toMatchObject({ event: 'crash.native', session: 'old', screen: '/track/[id]' });
    expect(fatal[0]?.message).toContain('API key not found');
    expect(fatal[0]?.data).toMatchObject({ stack: 'at com.google.maps', steps: [{ what: 'tap: الطيار فين؟' }] });
  });

  it('does not take a restart into a new version for a crash', async () => {
    const first = await launch();
    await first.log.pauseLog();
    const second = await launch();
    expect(second.sent.some((e) => e.event === 'crash.unknown')).toBe(false);
  });

  it('still reports a crash after a restart that did not happen', async () => {
    const first = await launch();
    await first.log.pauseLog();
    first.log.resumeLog();
    await first.wait(500);
    const second = await launch();
    expect(second.sent.some((e) => e.event === 'crash.unknown')).toBe(true);
  });

  it('reports a freeze from Android once', async () => {
    native.current = {
      setContext: () => {},
      takeCrash: async () => null,
      lastExit: async () => ({ at: 1797711794859, reason: 6, description: 'bg anr', foreground: true, trace: 'main' }),
    };
    expect((await launch()).sent.filter((e) => e.event === 'crash.not_responding')).toHaveLength(1);
    expect((await launch()).sent.filter((e) => e.event === 'crash.not_responding')).toHaveLength(0);
  });

  it('ignores a normal exit', async () => {
    native.current = { setContext: () => {}, takeCrash: async () => null, lastExit: async () => ({ at: 5, reason: 10 }) };
    expect((await launch()).sent.some((e) => e.level !== 'info')).toBe(false);
  });

  it('survives damaged saved state', async () => {
    store.set('mashaweer-log', '{oops');
    const { sent } = await launch();
    expect(sent.some((e) => e.event === 'app.start')).toBe(true);
  });
});
