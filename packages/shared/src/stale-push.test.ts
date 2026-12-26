import { describe, expect, it } from 'vitest';
import { asksForPickup, assignmentKey, finishedPickups, isStaleAssignment } from './stale-push';

// As the board and the push each write the same moment.
const AT = '2026-12-26T14:22:22.927174+00:00';
const SECONDS = Math.floor(Date.parse('2026-12-26T14:22:22Z') / 1000);
const row = (status: string, more: Partial<{ id: string; mine: boolean; accepted_at: string }> = {}) => ({
  id: 'o1',
  mine: true,
  status,
  accepted_at: AT,
  ...more,
});
const assigned = { order_id: 'o1', status: 'accepted', event: 'assigned', accepted: SECONDS };
const done = { id: 'o1', accepted: SECONDS };

describe('finishedPickups', () => {
  it('leaves an order that still waits to be picked up', () => {
    expect(finishedPickups(null, [row('accepted')])).toEqual([]);
    expect(finishedPickups([row('accepted')], [row('accepted')])).toEqual([]);
  });

  it('counts a pickup once, and on the first board too', () => {
    expect(finishedPickups([row('accepted')], [row('picked_up')])).toEqual([done]);
    expect(finishedPickups(null, [row('picked_up')])).toEqual([done]);
    expect(finishedPickups([row('picked_up')], [row('picked_up')])).toEqual([]);
  });

  it('counts an order of the courier that left the board: delivered, cancelled or moved', () => {
    expect(finishedPickups([row('accepted')], [])).toEqual([done]);
    expect(finishedPickups([row('picked_up')], [])).toEqual([done]);
  });

  it('says nothing about other couriers’ open orders', () => {
    expect(finishedPickups([row('requested', { mine: false })], [])).toEqual([]);
  });
});

describe('isStaleAssignment', () => {
  const over = new Set([assignmentKey(done)]);

  it('drops the assignment of a finished pickup', () => {
    expect(isStaleAssignment(assigned, over)).toBe(true);
  });

  it('keeps the same order given again later', () => {
    expect(isStaleAssignment({ ...assigned, accepted: SECONDS + 600 }, over)).toBe(false);
  });

  it('keeps every other push about the order', () => {
    expect(isStaleAssignment({ order_id: 'o1', status: 'cancelled' }, over)).toBe(false);
    expect(isStaleAssignment({ order_id: 'o1', status: 'accepted' }, over)).toBe(false);
    expect(isStaleAssignment(undefined, over)).toBe(false);
  });
});

describe('asksForPickup', () => {
  it('matches what asks the courier to go and get it, and nothing else', () => {
    expect(asksForPickup(assigned, done)).toBe(true);
    expect(asksForPickup({ order_id: 'o1', status: 'requested' }, done)).toBe(true);
    expect(asksForPickup({ order_id: 'o1', status: 'cancelled' }, done)).toBe(false);
    expect(asksForPickup({ order_id: 'o2', status: 'requested' }, done)).toBe(false);
  });
});
