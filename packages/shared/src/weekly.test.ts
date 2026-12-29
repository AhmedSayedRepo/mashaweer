import { describe, expect, it } from 'vitest';
import { freeUntil, weeklyFigures, type WeekNumbers } from './weekly';

const week: WeekNumbers = {
  from: '2027-01-02',
  to: '2027-01-08',
  counted_to: '2027-01-08',
  shops_ordered: 5,
  shops_every_day: 3,
  shift_days: 12,
  shift_delivered: 100,
  avg_accept_min: 4.2,
  cancelled_unaccepted: 2,
  trial_shops: 4,
  trial_paid: 1,
  second_week_couriers: 3,
  second_week_stayed: 2,
};
const values = (w: WeekNumbers) => Object.fromEntries(weeklyFigures(w).map((f) => [f.key, f.value]));

describe('weekly numbers', () => {
  it('reads a week', () => {
    expect(values(week)).toEqual({
      shops: '3 من أصل 5',
      per_shift: '8.3',
      accept: '4.2 دقيقة',
      unaccepted: '2',
      trials: '1 من أصل 4',
      stayed: '2 من أصل 3',
    });
  });

  it('says so when a number is not there, and makes none up', () => {
    const empty = { ...week, shops_ordered: 0, shift_days: null, shift_delivered: null, avg_accept_min: null, trial_shops: 0, second_week_couriers: 0 };
    expect(values(empty)).toMatchObject({ shops: 'مفيش أوردرات', per_shift: 'مش متسجّل', accept: '—', trials: 'مفيش محلات تجربة', stayed: 'لسه بدري' });
    expect(values({ ...week, shift_days: 0, shift_delivered: 0 }).per_shift).toBe('مفيش ورديات');
  });

  it('knows whether the free weeks still run', () => {
    expect(freeUntil('2027-01-14', '2027-01-14', true)).toBe('2027-01-14');
    expect(freeUntil('2027-01-14', '2027-01-15', true)).toBeNull();
    expect(freeUntil(null, '2027-01-15', true)).toBeNull();
    expect(freeUntil('2027-01-14', '2027-01-01', false)).toBeNull();
  });
});
