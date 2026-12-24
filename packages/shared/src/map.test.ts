import { describe, expect, it } from 'vitest';
import { MAP_HOME, turnTo } from './map';

const { lat, lng } = MAP_HOME;
const start = turnTo(undefined, lat, lng);

describe('the courier motorcycle heading', () => {
  it('faces where the courier went', () => {
    expect(start.deg).toBe(0);
    expect(turnTo(start, lat + 0.001, lng).deg).toBeCloseTo(0, 0);
    expect(turnTo(start, lat, lng + 0.001).deg).toBeCloseTo(90, 0);
    expect(Math.abs(turnTo(start, lat - 0.001, lng).deg)).toBeCloseTo(180, 0);
    expect(turnTo(start, lat, lng - 0.001).deg).toBeCloseTo(-90, 0);
  });

  it('keeps facing as before while the position only wanders', () => {
    expect(turnTo(start, lat + 0.00003, lng)).toBe(start);
  });

  it('turns the short way round', () => {
    // From a little west of north to a little east of it: on past 360, not back through the south.
    const west = { lat, lng, deg: 350 };
    expect(turnTo(west, lat + 0.001, lng + 0.0002).deg).toBeGreaterThan(360);
    expect(turnTo(west, lat + 0.001, lng + 0.0002).deg).toBeLessThan(380);
  });
});
