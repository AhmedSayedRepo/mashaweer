import { describe, expect, it } from 'vitest';
import { byDeadline, slaCounts, slaMinutes, slaView } from './sla';

const NOW = Date.parse('2026-12-25T19:30:00+02:00');
const ago = (minutes: number) => new Date(NOW - minutes * 60_000).toISOString();

describe('the time an order may take', () => {
  it('is the shop\'s own, or the standard one', () => {
    expect(slaMinutes(30, 45)).toBe(30);
    expect(slaMinutes(null, 60)).toBe(60);
    expect(slaMinutes(undefined, undefined)).toBe(45);
  });

  it('counts from the shop asking', () => {
    expect(slaView(ago(57), 45, NOW)).toMatchObject({ state: 'late', text: 'متأخر 12 دقيقة', of: '57 من 45 دقيقة', used: 1 });
    expect(slaView(ago(38), 45, NOW)).toMatchObject({ state: 'near', text: 'فاضل 7 دقايق' });
    expect(slaView(ago(15), 60, NOW)).toMatchObject({ state: 'ok', text: 'فاضل 45 دقيقة', used: 0.25 });
  });

  it('turns at the exact minute', () => {
    expect(slaView(ago(35), 45, NOW).state).toBe('near');
    expect(slaView(ago(34), 45, NOW).state).toBe('ok');
    expect(slaView(ago(45), 45, NOW)).toMatchObject({ state: 'late', text: 'المهلة خلصت' });
  });

  it('puts the most urgent first and counts them', () => {
    const views = [slaView(ago(15), 60, NOW), slaView(ago(40), 30, NOW), slaView(ago(57), 45, NOW)];
    expect(byDeadline(views, (v) => v).map((v) => v.text)).toEqual(['متأخر 12 دقيقة', 'متأخر 10 دقايق', 'فاضل 45 دقيقة']);
    expect(slaCounts(views)).toEqual({ late: 2, near: 0, ok: 1 });
  });
});
