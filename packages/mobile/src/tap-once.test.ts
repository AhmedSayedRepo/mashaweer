import { describe, expect, it, vi } from 'vitest';
import { tapOnce } from './tap-once';

const tap = (identifier: string, data?: Record<string, unknown>) => ({ notification: { request: { identifier, content: { data } } } });

describe('pressing a notification', () => {
  it('passes on its data once, however many times it is reported', () => {
    const onTap = vi.fn();
    const take = tapOnce(onTap);
    take(tap('a', { share: true }));
    take(tap('a', { share: true }));
    expect(onTap.mock.calls).toEqual([[{ share: true }]]);
    take(tap('b'));
    expect(onTap).toHaveBeenLastCalledWith({});
  });
  it('does nothing when the app was opened another way', () => {
    const onTap = vi.fn();
    tapOnce(onTap)(null);
    expect(onTap).not.toHaveBeenCalled();
  });
});
