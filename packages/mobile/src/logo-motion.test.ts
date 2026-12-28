import { describe, expect, it } from 'vitest';
import { motion, points } from './logo-motion';

const loops = [motion.shop.hop, motion.shop.squash, motion.shop.flap, motion.courier.bob, motion.courier.box, motion.admin.nudge];

describe('the sign-in pictures', () => {
  it('end each round where they began, so the loop does not jump', () => {
    for (const m of loops) expect(m.at(1)).toBeCloseTo(m.at(0), 5);
  });

  it('stand as they were drawn before they start', () => {
    expect(motion.shop.hop.at(0)).toBeCloseTo(0);
    expect(motion.shop.squash.at(0)).toBe(1);
    expect(motion.shop.flap.at(0)).toBe(1);
    expect(motion.admin.nudge.at(0)).toBeCloseTo(0);
  });

  it('move quickly and stay small', () => {
    for (const m of loops) expect(m.ms).toBeLessThanOrEqual(1800);
    for (const m of [motion.shop.hop, motion.courier.box, motion.admin.nudge]) {
      const values = points(m).outputRange;
      expect(Math.max(...values) - Math.min(...values)).toBeGreaterThan(3);
      expect(Math.max(...values.map(Math.abs))).toBeLessThanOrEqual(9);
    }
  });

  it('hand Animated rising points from 0 to 1, scaled', () => {
    const { inputRange, outputRange } = points(motion.shop.hop, (v) => v / 2);
    expect(inputRange[0]).toBe(0);
    expect(inputRange.at(-1)).toBe(1);
    expect(inputRange.every((u, i) => i === 0 || u > inputRange[i - 1]!)).toBe(true);
    expect(Math.min(...outputRange)).toBeCloseTo(-4.5, 1);
  });

  it('sends the lines of wind one after another', () => {
    expect(motion.courier.wind(0).at(0)).toBe(0);
    expect(motion.courier.wind(0.45).at(0)).toBeCloseTo(0.45, 5);
    expect(motion.courier.wind(0.75).at(0.5)).toBeCloseTo(0.25, 5);
  });
});
