import { beforeEach, describe, expect, it, vi } from 'vitest';

const phone = vi.hoisted(() => ({
  installed: '20' as string | null,
  rows: [] as { app: string; version: string; build: number; url: string }[],
  state: { supported: true, allowed: true },
  channel: null as string | null,
  app: 'shop' as string | null,
}));
const native = vi.hoisted(() => ({ present: true, state: vi.fn(), openSettings: vi.fn(), download: vi.fn(), install: vi.fn() }));
const rpc = vi.hoisted(() => vi.fn());
const openURL = vi.hoisted(() => vi.fn());
const log = vi.hoisted(() => ({ appName: () => phone.app, logError: vi.fn(), logEvent: vi.fn(), pauseLog: vi.fn(), resumeLog: vi.fn() }));
const free = vi.hoisted(() => ({ value: true }));

vi.mock('@mashaweer/shared', () => ({ tr: (text: string, v?: string) => text.replace('{0}', v ?? '') }));
vi.mock('@mashaweer/self-update', () => ({
  get selfUpdate() {
    return native.present ? native : null;
  },
}));
vi.mock('expo', () => ({ requireOptionalNativeModule: () => ({ nativeBuildVersion: phone.installed }) }));
vi.mock('expo-constants', () => ({ default: { executionEnvironment: 'bare' }, ExecutionEnvironment: { StoreClient: 'storeClient' } }));
vi.mock('expo-updates', () => ({
  get channel() {
    return phone.channel;
  },
}));
vi.mock('react-native', () => ({ Platform: { OS: 'android' }, Linking: { openURL } }));
vi.mock('./log', () => log);
vi.mock('./supabase', () => ({ getSupabase: () => ({ rpc }) }));
vi.mock('./updates', () => ({ nothingAtStake: () => free.value }));

const release = (build: number, app = 'shop') => ({ app, version: `1.1.${build}`, build, url: `https://files.example/${build}.apk` });

const load = async () => {
  vi.resetModules();
  return import('./apk-update');
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('__DEV__', false);
  Object.assign(phone, { installed: '20', rows: [release(21)], channel: null, app: 'shop' });
  Object.assign(phone, { state: { supported: true, allowed: true } });
  free.value = true;
  native.present = true;
  for (const f of [native.state, native.openSettings, native.download, native.install, rpc, openURL]) f.mockReset();
  native.state.mockImplementation(() => phone.state);
  native.download.mockResolvedValue(undefined);
  native.install.mockResolvedValue('done');
  rpc.mockImplementation(async () => ({ data: phone.rows, error: null }));
  openURL.mockResolvedValue(undefined);
});

describe('finding a newer file', () => {
  it('fetches it by itself and has it ready', async () => {
    const { checkApk, apkState } = await load();
    await checkApk();
    expect(native.download).toHaveBeenCalledWith('https://files.example/21.apk', 21);
    expect(apkState()).toEqual({ apk: { version: '1.1.21', build: 21, url: 'https://files.example/21.apk' }, step: 'ready' });
    expect(native.install).not.toHaveBeenCalled();
  });

  it.each([
    ['the installed build is the newest', () => void (phone.rows = [release(20)])],
    ['only another app has a new one', () => void (phone.rows = [release(30, 'courier')])],
    ['it came from a store', () => void (phone.channel = 'production')],
    ['the build number is unknown', () => void (phone.installed = null)],
  ])('says nothing when %s', async (_name, setUp) => {
    setUp();
    const { checkApk, apkState } = await load();
    await checkApk();
    expect(apkState()).toBeNull();
    expect(native.download).not.toHaveBeenCalled();
  });

  it('knows the admin app by the name of its release', async () => {
    phone.app = 'admin_mobile';
    phone.rows = [release(25, 'admin-mobile')];
    const { checkApk, apkState } = await load();
    await checkApk();
    expect(apkState()?.apk.build).toBe(25);
  });

  it('asks the server at most every ten minutes, but again soon when it was told nothing about this app', async () => {
    phone.rows = [release(20)];
    const { checkApk } = await load();
    await checkApk();
    await checkApk();
    expect(rpc).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(11 * 60_000);
    phone.rows = [];
    await checkApk();
    await checkApk();
    expect(rpc).toHaveBeenCalledTimes(3);
  });

  it('fetches without being asked only once, so a bad network is not paid for again and again', async () => {
    native.download.mockRejectedValue(new Error('no network'));
    const { checkApk, apkState } = await load();
    await checkApk();
    await checkApk();
    expect(native.download).toHaveBeenCalledTimes(1);
    expect(apkState()?.step).toBe('get');
  });
});

describe('installing', () => {
  it('installs without asking when the person leaves the app', async () => {
    const { checkApk, leaveApk } = await load();
    await checkApk();
    await leaveApk();
    expect(native.install).toHaveBeenCalledWith(false, expect.any(String), expect.any(String));
  });

  it('leaves the app alone while a screen has something to lose', async () => {
    const { checkApk, leaveApk } = await load();
    await checkApk();
    free.value = false;
    await leaveApk();
    expect(native.install).not.toHaveBeenCalled();
  });

  it('installs at once when the person presses', async () => {
    const { checkApk, pressApk } = await load();
    await checkApk();
    free.value = false;
    await pressApk();
    expect(native.install).toHaveBeenCalledWith(true, expect.any(String), expect.any(String));
  });

  it('stops trying unseen on a phone that asks every time', async () => {
    native.install.mockResolvedValue('needs_user');
    const { checkApk, leaveApk, apkState } = await load();
    await checkApk();
    await leaveApk();
    await leaveApk();
    expect(native.install).toHaveBeenCalledTimes(1);
    expect(apkState()?.step).toBe('ready');
  });

  it('does not throw away the question Android is asking when the app goes behind it', async () => {
    native.install.mockResolvedValue('asked');
    const { checkApk, pressApk, leaveApk, apkState } = await load();
    await checkApk();
    await pressApk();
    await leaveApk();
    expect(native.install).toHaveBeenCalledTimes(1);
    await checkApk();
    expect(apkState()?.step).toBe('ready');
  });

  it('asks for the permission first, then goes on by itself', async () => {
    phone.state = { supported: true, allowed: false };
    const { checkApk, pressApk, apkState } = await load();
    await checkApk();
    expect(apkState()?.step).toBe('allow');
    expect(native.download).not.toHaveBeenCalled();
    await pressApk();
    expect(native.openSettings).toHaveBeenCalledTimes(1);
    phone.state = { supported: true, allowed: true };
    await checkApk();
    expect(native.install).toHaveBeenCalledWith(true, expect.any(String), expect.any(String));
  });

  it('falls back to the browser when the phone refuses', async () => {
    native.install.mockResolvedValue('failed');
    const { checkApk, pressApk, apkState } = await load();
    await checkApk();
    await pressApk();
    expect(apkState()?.step).toBe('failed');
    await pressApk();
    expect(openURL).toHaveBeenCalledWith('https://files.example/21.apk');
  });

  it('offers the file in the browser to an app installed before it could update itself', async () => {
    native.present = false;
    const { checkApk, pressApk, apkState } = await load();
    await checkApk();
    expect(apkState()?.step).toBe('browser');
    await pressApk();
    expect(openURL).toHaveBeenCalledWith('https://files.example/21.apk');
  });
});
