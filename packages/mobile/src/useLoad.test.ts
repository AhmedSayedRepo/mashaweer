import { expect, it, vi } from 'vitest';

vi.mock('./auth', () => ({ useAuth: () => ({ session: null }) }));
vi.mock('./log', () => ({ logError: vi.fn() }));
vi.mock('react-native', () => ({ AppState: {} }));

import { loadView, settleFailed } from './useLoad';

const first = { userId: 'a', version: 0, data: { status: 'pending' } };

it('is loading until the first answer', () => {
  expect(loadView(null, 'a', 0)).toEqual({ data: undefined, latest: undefined, refreshing: false });
});

it('keeps the last answer to show while it is loading again', () => {
  expect(loadView(first, 'a', 1)).toEqual({ data: undefined, latest: first.data, refreshing: true });
});

it('never shows one account the answer of another', () => {
  expect(loadView(first, 'b', 0)).toEqual({ data: undefined, latest: undefined, refreshing: false });
  expect(loadView(first, null, 0)).toEqual({ data: null, latest: null, refreshing: false });
});

it('goes back to the last answer when loading again fails', () => {
  const after = settleFailed(first, 'a', 1);
  expect(loadView(after, 'a', 1)).toEqual({ data: first.data, latest: first.data, refreshing: false });
});

it('does not reuse another account\'s answer after a failure', () => {
  expect(settleFailed(first, 'b', 0)).toBeNull();
});
