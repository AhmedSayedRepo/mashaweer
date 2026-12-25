import { describe, expect, it } from 'vitest';
import { addDays, deliveredRate, fillReportDays, inCairoDays, isDay, minutesAr, queryBounds, reportRanges } from './report';

describe('report helpers', () => {
  it('adds days across months', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('fills missing days with zeros', () => {
    const days = fillReportDays([{ day: '2026-12-20', orders: 3, delivered: 2, cancelled: 1 }], '2026-12-19', '2026-12-21');
    expect(days.map((d) => d.day)).toEqual(['2026-12-19', '2026-12-20', '2026-12-21']);
    expect(days[0]!.orders).toBe(0);
    expect(days[1]!.orders).toBe(3);
  });

  it('offers ranges ending today', () => {
    const r = reportRanges('2026-12-21');
    expect(r.find((x) => x.key === '7d')).toMatchObject({ from: '2026-12-15', to: '2026-12-21' });
    expect(r.find((x) => x.key === 'month')).toMatchObject({ from: '2026-12-01' });
  });

  it('formats minutes and rates', () => {
    expect(minutesAr(null)).toBe('—');
    expect(minutesAr(12.46)).toBe('12.5 دقيقة');
    expect(minutesAr(2)).toBe('دقيقتين');
    expect(minutesAr(434.3)).toBe('7 ساعات و 14 دقيقة');
    expect(minutesAr(7)).toBe('7 دقايق');
    expect(deliveredRate({ orders: 0, delivered: 0 })).toBeNull();
    expect(deliveredRate({ orders: 3, delivered: 2 })).toBe(67);
  });
});

it('counts a moment in the Cairo day it happened on', () => {
  // 23:30 UTC is already the next morning in Cairo.
  expect(inCairoDays('2026-12-21T23:30:00Z', '2026-12-22', '2026-12-22')).toBe(true);
  expect(inCairoDays('2026-12-21T23:30:00Z', '2026-12-21', '2026-12-21')).toBe(false);
  expect(inCairoDays(null, '2026-12-01', '2026-12-31')).toBe(false);
  expect(queryBounds('2026-12-22', '2026-12-22')).toEqual({ since: '2026-12-21T00:00:00Z', until: '2026-12-24T00:00:00Z' });
  expect(isDay('2026-12-22')).toBe(true);
  expect(isDay('today')).toBe(false);
  expect(isDay(undefined)).toBe(false);
});
