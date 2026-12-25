import { beforeEach, describe, expect, it, vi } from 'vitest';

const app = vi.hoisted(() => ({ currentState: 'active' }));
const log = vi.hoisted(() => ({ logError: vi.fn(), logEvent: vi.fn(), logStep: vi.fn() }));
vi.mock('react-native', () => ({ AppState: app, Linking: {} }));
vi.mock('./log', () => log);
vi.mock('./auth', () => ({ useAuth: () => ({ session: null }) }));
vi.mock('./supabase', () => ({ getSupabase: vi.fn() }));

import { liveTopic, logChannel } from './live';

beforeEach(() => {
  app.currentState = 'active';
  for (const f of Object.values(log)) f.mockReset();
});

describe('logChannel', () => {
  it('records a live connection that drops while the app is on the screen', () => {
    logChannel('courier-board', 'CHANNEL_ERROR', new Error('socket closed: 1000'));
    expect(log.logEvent).toHaveBeenCalledWith('warn', 'live.disconnected', 'courier-board: socket closed: 1000');
  });

  it('is not a problem when the app is off the screen', () => {
    app.currentState = 'background';
    logChannel('courier-board', 'CHANNEL_ERROR', new Error('socket closed: 1000'));
    logChannel('courier-board', 'TIMED_OUT');
    expect(log.logEvent).not.toHaveBeenCalled();
    expect(log.logStep).toHaveBeenCalledWith('live courier-board CHANNEL_ERROR');
  });
});

describe('liveTopic', () => {
  it('gives a second screen of the same courier a channel of its own', () => {
    const first = liveTopic('admin-courier', 'admin', 'courier');
    const second = liveTopic('admin-courier', 'admin', 'courier');
    expect(first).toMatch(/^admin-courier:admin:courier:\d+$/);
    expect(second).not.toBe(first);
  });
});
