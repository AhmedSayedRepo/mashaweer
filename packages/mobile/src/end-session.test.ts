import { beforeEach, expect, it, vi } from 'vitest';

const store = new Map<string, string>();
const signOut = vi.fn();
const dismissed = vi.hoisted(() => ({ dismissAllNotificationsAsync: vi.fn(async () => {}), clearLastNotificationResponse: vi.fn() }));
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getAllKeys: async () => [...store.keys()],
    multiRemove: async (keys: string[]) => keys.forEach((k) => store.delete(k)),
  },
}));
vi.mock('expo-notifications', () => dismissed);
vi.mock('react-native', () => ({ Platform: { OS: 'android' } }));
vi.mock('./supabase', () => ({ getSupabase: () => ({ auth: { signOut } }) }));

import { clearNotifications, endSession } from './end-session';

const TOKEN = 'sb-abc-auth-token';

beforeEach(() => {
  store.clear();
  store.set(TOKEN, 'a session');
  store.set('mashaweer-lang', 'ar');
  signOut.mockReset().mockResolvedValue({ error: null });
});

it('leaves the rest to the server when it answers', async () => {
  await endSession('global');
  expect(signOut.mock.calls).toEqual([[{ scope: 'global' }]]);
});

it('takes the session off the phone when the server does not answer', async () => {
  signOut.mockResolvedValueOnce({ error: new Error('no network') });
  await endSession('global');
  expect([...store.keys()]).toEqual(['mashaweer-lang']);
  // The second one tells the app that the session ended.
  expect(signOut).toHaveBeenLastCalledWith({ scope: 'local' });

  store.set(TOKEN, 'a session');
  signOut.mockRejectedValueOnce(new Error('no network'));
  await endSession('local');
  expect(store.has(TOKEN)).toBe(false);
});

it('clears the notifications already shown', async () => {
  await clearNotifications();
  expect(dismissed.dismissAllNotificationsAsync).toHaveBeenCalledTimes(1);
  expect(dismissed.clearLastNotificationResponse).toHaveBeenCalledTimes(1);
});
