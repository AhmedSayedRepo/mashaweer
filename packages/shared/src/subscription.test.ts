import { describe, expect, it } from 'vitest';
import { cairoToday, nextSubscriptionStart, subscriptionPlanAr, subscriptionState } from './subscription';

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

describe('nextSubscriptionStart', () => {
  it('starts the day after a subscription that still runs, so no paid day is lost', () => {
    expect(nextSubscriptionStart('2026-12-23', '2026-12-22')).toBe('2026-12-24');
    expect(nextSubscriptionStart('2026-12-22', '2026-12-22')).toBe('2026-12-23');
  });
  it('starts today when the last one is over, or there was none', () => {
    expect(nextSubscriptionStart('2026-12-20', '2026-12-22')).toBe('2026-12-22');
    expect(nextSubscriptionStart(null, '2026-12-22')).toBe('2026-12-22');
  });
});

describe('subscriptionPlanAr', () => {
  it('names the two subscriptions', () => {
    expect(subscriptionPlanAr(false)).toBe('مشاوير لوحده');
    expect(subscriptionPlanAr(true)).toBe('مشاوير مع Relay');
  });
});
