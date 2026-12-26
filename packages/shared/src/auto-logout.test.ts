import { describe, expect, it } from 'vitest';
import { autoLogoutSetting, cairoShift, idleTooLong } from './auto-logout';

/** A time on the device's own clock. */
const at = (day: number, hour: number, min = 0) => new Date(2026, 11, day, hour, min).getTime();
const night = { idleMin: 60, from: 0, to: 6 };

describe('idleTooLong', () => {
  it('waits for the whole idle time', () => {
    expect(idleTooLong(night, at(10, 1), at(10, 1, 59))).toBe(false);
    expect(idleTooLong(night, at(10, 1), at(10, 2))).toBe(true);
  });

  it('leaves people alone outside the hours', () => {
    expect(idleTooLong(night, at(10, 14), at(10, 18))).toBe(false);
    expect(idleTooLong(night, at(10, 22), at(10, 23, 59))).toBe(false);
  });

  it('signs out after midnight someone quiet since before it', () => {
    expect(idleTooLong(night, at(10, 23, 30), at(11, 0, 29))).toBe(false);
    expect(idleTooLong(night, at(10, 23, 30), at(11, 0, 30))).toBe(true);
    expect(idleTooLong(night, at(10, 22), at(11, 0, 1))).toBe(true);
  });

  it('signs out in the morning an app left shut through the night', () => {
    expect(idleTooLong(night, at(10, 22), at(11, 9))).toBe(true);
    expect(idleTooLong(night, at(11, 4, 30), at(11, 9))).toBe(true);
    // Last touched near the end of the hours: the hour was never up inside them.
    expect(idleTooLong(night, at(11, 5, 30), at(11, 9))).toBe(false);
    // Away for days.
    expect(idleTooLong(night, at(8, 12), at(11, 12))).toBe(true);
  });

  it('takes hours that pass midnight', () => {
    const late = { idleMin: 30, from: 23, to: 5 };
    expect(idleTooLong(late, at(10, 23), at(10, 23, 30))).toBe(true);
    expect(idleTooLong(late, at(11, 2), at(11, 2, 30))).toBe(true);
    expect(idleTooLong(late, at(10, 12), at(10, 20))).toBe(false);
  });

  it('works all day when both hours are the same', () => {
    expect(idleTooLong({ idleMin: 30, from: 0, to: 0 }, at(10, 14), at(10, 14, 30))).toBe(true);
  });

  it('keeps someone in when the clock was set back', () => {
    expect(idleTooLong(night, at(11, 3), at(11, 1))).toBe(false);
  });
});

describe('cairoShift', () => {
  it('reads the hours as Cairo does, on a machine in any time zone', () => {
    for (const [utc, hour] of [['2026-12-10T22:30:05Z', 0], ['2026-12-10T10:00:00Z', 12], ['2026-07-10T21:15:00Z', 0]] as const) {
      const now = Date.parse(utc);
      expect(new Date(now + cairoShift(now)).getHours()).toBe(hour);
    }
  });

  it('signs out by Cairo midnight', () => {
    const last = Date.parse('2026-12-10T20:00:00Z');
    const due = (utc: string) => {
      const now = Date.parse(utc);
      const shift = cairoShift(now);
      return idleTooLong(night, last + shift, now + shift);
    };
    expect(due('2026-12-10T21:59:00Z')).toBe(false);
    expect(due('2026-12-10T22:01:00Z')).toBe(true);
  });
});

describe('autoLogoutSetting', () => {
  it('reads the saved setting', () => {
    expect(autoLogoutSetting({ shop: true, courier: false, admin: true, idle_min: 60, from: 0, to: 6 })).toEqual({ shop: true, courier: false, admin: true, idleMin: 60, from: 0, to: 6 });
  });

  it('signs nobody out without a setting that makes sense', () => {
    expect(autoLogoutSetting(undefined)).toBeNull();
    expect(autoLogoutSetting(45)).toBeNull();
    expect(autoLogoutSetting({ shop: true, idle_min: 1, from: 0, to: 6 })).toBeNull();
    expect(autoLogoutSetting({ shop: true, idle_min: 60, from: 24, to: 6 })).toBeNull();
  });
});
