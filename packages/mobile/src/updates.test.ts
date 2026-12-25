import { beforeEach, describe, expect, it, vi } from 'vitest';

const updates = vi.hoisted(() => ({
  isEnabled: true,
  checkForUpdateAsync: vi.fn(),
  fetchUpdateAsync: vi.fn(),
  reloadAsync: vi.fn(),
}));
const constants = vi.hoisted(() => ({ executionEnvironment: 'standalone' }));
const log = vi.hoisted(() => ({ logError: vi.fn(), pauseLog: vi.fn(), resumeLog: vi.fn() }));
const store = vi.hoisted(() => new Map<string, string>());
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: { getItem: async (k: string) => store.get(k) ?? null, setItem: async (k: string, v: string) => void store.set(k, v) },
}));
vi.mock('expo-updates', () => updates);
vi.mock('expo-constants', () => ({ default: constants, ExecutionEnvironment: { StoreClient: 'storeClient' } }));
vi.mock('./log', () => log);

const load = async () => {
  vi.resetModules();
  return import('./updates');
};

beforeEach(() => {
  store.clear();
  vi.useFakeTimers();
  vi.stubGlobal('__DEV__', false);
  updates.isEnabled = true;
  constants.executionEnvironment = 'standalone';
  for (const f of [updates.checkForUpdateAsync, updates.fetchUpdateAsync, updates.reloadAsync, ...Object.values(log)]) f.mockReset();
  updates.checkForUpdateAsync.mockResolvedValue({ isAvailable: true });
  updates.fetchUpdateAsync.mockResolvedValue({ isNew: true });
  updates.reloadAsync.mockResolvedValue(undefined);
});

describe('looking for an update', () => {
  it('downloads a new version when there is one', async () => {
    const { lookForUpdate } = await load();
    await lookForUpdate();
    expect(updates.fetchUpdateAsync).toHaveBeenCalledTimes(1);
  });

  it('downloads nothing when this is the newest', async () => {
    updates.checkForUpdateAsync.mockResolvedValue({ isAvailable: false });
    const { lookForUpdate } = await load();
    await lookForUpdate();
    expect(updates.fetchUpdateAsync).not.toHaveBeenCalled();
  });

  it('asks at most once every ten minutes', async () => {
    const { lookForUpdate } = await load();
    await lookForUpdate();
    await vi.advanceTimersByTimeAsync(9 * 60_000);
    await lookForUpdate();
    expect(updates.checkForUpdateAsync).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(2 * 60_000);
    await lookForUpdate();
    expect(updates.checkForUpdateAsync).toHaveBeenCalledTimes(2);
  });

  it('asks again next time when there was no network', async () => {
    updates.checkForUpdateAsync.mockRejectedValueOnce(new Error('no network'));
    const { lookForUpdate } = await load();
    await expect(lookForUpdate()).resolves.toBeUndefined();
    await lookForUpdate();
    expect(updates.fetchUpdateAsync).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['Expo Go', () => void (constants.executionEnvironment = 'storeClient')],
    ['development', () => void vi.stubGlobal('__DEV__', true)],
    ['a build without updates', () => void (updates.isEnabled = false)],
  ])('never asks in %s, where it would only fail', async (_name, setUp) => {
    setUp();
    const { lookForUpdate } = await load();
    await lookForUpdate();
    expect(updates.checkForUpdateAsync).not.toHaveBeenCalled();
  });
});

describe('starting the new version', () => {
  it('closes the log first, so the restart is not reported as a crash', async () => {
    const order: string[] = [];
    log.pauseLog.mockImplementation(async () => void order.push('log'));
    updates.reloadAsync.mockImplementation(async () => void order.push('reload'));
    const { startUpdate } = await load();
    expect(await startUpdate()).toBe(true);
    expect(order).toEqual(['log', 'reload']);
  });

  it('goes on with the running version when the restart fails', async () => {
    updates.reloadAsync.mockRejectedValue(new Error('cannot reload'));
    const { startUpdate } = await load();
    expect(await startUpdate()).toBe(false);
    expect(log.resumeLog).toHaveBeenCalledTimes(1);
    expect(log.logError).toHaveBeenCalledTimes(1);
  });
});

describe('starting it without being asked', () => {
  it('starts a version that arrives just after the app is opened', async () => {
    const { startUpdateIfFree, markOpened } = await load();
    markOpened();
    await vi.advanceTimersByTimeAsync(5000);
    await startUpdateIfFree('u1');
    expect(updates.reloadAsync).toHaveBeenCalledTimes(1);
  });

  it('waits a moment for the first screen to say whether it is busy', async () => {
    const { startUpdateIfFree, markOpened } = await load();
    markOpened();
    await vi.advanceTimersByTimeAsync(500);
    await startUpdateIfFree('u1');
    expect(updates.reloadAsync).not.toHaveBeenCalled();
  });

  it('leaves someone alone who has been using the app for a while', async () => {
    const { startUpdateIfFree, markOpened } = await load();
    markOpened();
    await vi.advanceTimersByTimeAsync(60_000);
    await startUpdateIfFree('u1');
    expect(updates.reloadAsync).not.toHaveBeenCalled();
  });

  it('never cuts off a form or a delivery, and goes on once it is over', async () => {
    const { startUpdateIfFree, markOpened, holdUpdate } = await load();
    markOpened();
    const release = holdUpdate();
    const other = holdUpdate();
    await vi.advanceTimersByTimeAsync(5000);
    release();
    release();
    await startUpdateIfFree('u1');
    expect(updates.reloadAsync).not.toHaveBeenCalled();
    other();
    await startUpdateIfFree('u1');
    expect(updates.reloadAsync).toHaveBeenCalledTimes(1);
  });

  it('tries each version once, so a broken one cannot restart the app forever', async () => {
    const first = await load();
    first.markOpened();
    await vi.advanceTimersByTimeAsync(5000);
    await first.startUpdateIfFree('u1');
    const second = await load();
    second.markOpened();
    await vi.advanceTimersByTimeAsync(5000);
    await second.startUpdateIfFree('u1');
    expect(updates.reloadAsync).toHaveBeenCalledTimes(1);
    await second.startUpdateIfFree('u2');
    expect(updates.reloadAsync).toHaveBeenCalledTimes(2);
  });

  it('restarts for another look on its own only when free, and at once when asked', async () => {
    const { holdUpdate, restartIfFree, restartOnRequest } = await load();
    holdUpdate();
    await expect(restartIfFree()).resolves.toBe(false);
    expect(updates.reloadAsync).not.toHaveBeenCalled();
    await expect(restartOnRequest()).resolves.toBe(true);
    expect(updates.reloadAsync).toHaveBeenCalledTimes(1);
  });

  it('says it could not restart where updates are off', async () => {
    updates.isEnabled = false;
    const { restartOnRequest } = await load();
    await expect(restartOnRequest()).resolves.toBe(false);
    expect(updates.reloadAsync).not.toHaveBeenCalled();
  });

  it('counts coming back as opening only after two minutes away', async () => {
    const { cameBack } = await load();
    expect(cameBack(60_000)).toBe(false);
    expect(cameBack(3 * 60_000)).toBe(true);
  });
});
