import { describe, expect, it } from 'vitest';
import { cairoToday, subscriptionState } from './subscription';

describe('subscriptionState', () => {
  const today = '2026-12-19';
  it('none when there is no subscription', () => {
    expect(subscriptionState(null, today)).toEqual({ kind: 'none' });
  });
  it('active when more than 5 days remain', () => {
    expect(subscriptionState('2027-01-10', today)).toEqual({ kind: 'active' });
  });
  it('ending soon within the last 5 days, counting today', () => {
    expect(subscriptionState('2026-12-23', today)).toEqual({ kind: 'ending_soon', daysLeft: 5 });
    expect(subscriptionState('2026-12-19', today)).toEqual({ kind: 'ending_soon', daysLeft: 1 });
  });
  it('expired the day after ends_on', () => {
    expect(subscriptionState('2026-12-18', today)).toEqual({ kind: 'expired' });
  });
});

describe('cairoToday', () => {
  it('uses Cairo time, not UTC', () => {
    // 23:30 UTC on Dec 19 is already Dec 20 in Cairo (UTC+2).
    expect(cairoToday(new Date('2026-12-19T23:30:00Z'))).toBe('2026-12-20');
    expect(cairoToday(new Date('2026-12-19T10:00:00Z'))).toBe('2026-12-19');
  });
});
