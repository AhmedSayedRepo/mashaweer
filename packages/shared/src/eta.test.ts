import { describe, expect, it } from 'vitest';
import { readRoad, readTraffic, roadUrl, trafficUrl } from '../../../supabase/functions/order-eta/routes';
import { etaAr } from './eta';

const now = Date.parse('2026-12-23T12:00:00Z');
const inMin = (m: number) => new Date(now + m * 60000).toISOString();
const eta = (a: number, b: number) => etaAr(inMin(a), inMin(b), now);

describe('etaAr', () => {
  it('says a range', () => {
    expect(eta(5, 9)).toBe('خلال 5 لـ 9 دقايق');
    expect(eta(12.7, 17.2)).toBe('خلال 12 لـ 18 دقيقة');
  });
  it('rounds a long wait to five minutes', () => {
    expect(eta(17, 26)).toBe('خلال 15 لـ 30 دقيقة');
    expect(eta(48, 71)).toBe('خلال ساعة و 15 دقيقة');
  });
  it('gives only the end when the start is now or passed', () => {
    expect(eta(1.5, 4)).toBe('خلال 4 دقايق');
    expect(eta(-6, 0.5)).toBe('خلال دقيقة');
  });
  it('is null once late', () => {
    expect(eta(-9, 0)).toBeNull();
    expect(eta(-9, -3)).toBeNull();
  });
});

describe('routing services', () => {
  const points = [{ lat: 29.98, lng: 31.09 }, { lat: 29.976, lng: 31.085 }, { lat: 29.97, lng: 31.1 }];
  it('puts the points in the order each service wants', () => {
    expect(trafficUrl(points, 'k')).toContain('/29.98,31.09:29.976,31.085:29.97,31.1/json?traffic=true');
    expect(roadUrl(points)).toContain('/driving/31.09,29.98;31.085,29.976;31.1,29.97?');
  });
  const two = points.slice(0, 2);
  it('reads the seconds of each part', () => {
    const leg = (travelTimeInSeconds: number, lengthInMeters: number) => ({ summary: { travelTimeInSeconds, lengthInMeters } });
    expect(readTraffic({ routes: [{ legs: [leg(120, 900), leg(300, 2400)] }] }, points)).toEqual({ source: 'traffic', legs: [120, 300] });
    expect(readRoad({ code: 'Ok', routes: [{ legs: [{ duration: 61.6, distance: 900 }] }] }, two)).toEqual({ source: 'road', legs: [62] });
  });
  it('refuses an answer that is not whole', () => {
    expect(readTraffic({ error: 'quota' }, two)).toBeNull();
    expect(readTraffic({ routes: [{ legs: [{ summary: {} }] }] }, two)).toBeNull();
    expect(readRoad({ code: 'NoRoute' }, two)).toBeNull();
    expect(readRoad({ code: 'Ok', routes: [{ legs: [{ duration: 5, distance: 10 }] }] }, points)).toBeNull();
  });
  it('believes a long way around, but not from next to the door', () => {
    const around = { code: 'Ok', routes: [{ legs: [{ duration: 1280, distance: 8163 }] }] };
    expect(readRoad(around, [{ lat: 29.976, lng: 31.085 }, { lat: 29.985, lng: 31.1 }])).toEqual({ source: 'road', legs: [1280] });
    expect(readRoad(around, [{ lat: 29.976, lng: 31.085 }, { lat: 29.9765, lng: 31.0855 }])).toBeNull();
  });
});
