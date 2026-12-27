import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { coalesce } from './coalesce';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('coalesce', () => {
  it('runs a lone change at once', () => {
    const run = vi.fn();
    coalesce(run, 3000).call();
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('turns a burst into one run now and one after the gap', () => {
    const run = vi.fn();
    const c = coalesce(run, 3000);
    for (let i = 0; i < 20; i++) c.call();
    expect(run).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(3000);
    expect(run).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(10_000);
    expect(run).toHaveBeenCalledTimes(2);
  });

  it('forgets what was waiting once stopped', () => {
    const run = vi.fn();
    const c = coalesce(run, 3000);
    c.call();
    c.call();
    c.stop();
    vi.advanceTimersByTime(5000);
    expect(run).toHaveBeenCalledTimes(1);
  });
});
