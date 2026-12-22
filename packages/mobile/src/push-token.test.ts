import { beforeEach, expect, it, vi } from 'vitest';

const store = new Map<string, string>();
const rpc = vi.fn();
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: async (k: string) => store.get(k) ?? null,
    setItem: async (k: string, v: string) => void store.set(k, v),
    removeItem: async (k: string) => void store.delete(k),
  },
}));
vi.mock('./supabase', () => ({ getSupabase: () => ({ rpc }) }));

import { forgetPushToken, savePushToken } from './push-token';

beforeEach(() => {
  store.clear();
  rpc.mockReset().mockResolvedValue({ error: null });
});

it('takes this phone off the account that is signing out', async () => {
  await savePushToken('ExponentPushToken[a]');
  await forgetPushToken();
  expect(rpc.mock.calls).toEqual([['unregister_push_token', { p_token: 'ExponentPushToken[a]' }]]);
  await forgetPushToken();
  expect(rpc).toHaveBeenCalledTimes(1);
});

it('does nothing on a phone that never registered', async () => {
  await forgetPushToken();
  expect(rpc).not.toHaveBeenCalled();
});

it('never blocks signing out: no network, or no answer', async () => {
  await savePushToken('ExponentPushToken[a]');
  rpc.mockRejectedValue(new Error('no network'));
  await expect(forgetPushToken()).resolves.toBeUndefined();
  await savePushToken('ExponentPushToken[a]');
  rpc.mockReturnValue(new Promise(() => {}));
  await expect(forgetPushToken(20)).resolves.toBeUndefined();
});
