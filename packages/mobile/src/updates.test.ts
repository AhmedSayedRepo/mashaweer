import { beforeEach, describe, expect, it, vi } from 'vitest';

const updates = vi.hoisted(() => ({
  isEnabled: true,
  checkForUpdateAsync: vi.fn(),
  fetchUpdateAsync: vi.fn(),
  reloadAsync: vi.fn(),
}));
const constants = vi.hoisted(() => ({ executionEnvironment: 'standalone' }));
const log = vi.hoisted(() => ({ logError: vi.fn(), pauseLog: vi.fn(), resumeLog: vi.fn() }));
vi.mock('expo-updates', () => updates);
vi.mock('expo-constants', () => ({ default: constants, ExecutionEnvironment: { StoreClient: 'storeClient' } }));
vi.mock('./log', () => log);

const load = async () => {
  vi.resetModules();
  return import('./updates');
};

beforeEach(() => {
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
