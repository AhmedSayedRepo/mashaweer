/**
 * How each app's picture moves on its sign-in screen. A movement is one round of a loop: how long it
 * takes, and the value at each point of it (u from 0 to 1). Lengths are in points of the full-size
 * picture; the small one moves as much less.
 */
export type Movement = { ms: number; at: (u: number) => number };

/** Out and back once while u goes from 0 to 1, still otherwise. */
const bump = (u: number) => (u > 0 && u < 1 ? Math.sin(Math.PI * u) : 0);
/** A movement told in seconds. */
const timed = (seconds: number, at: (t: number) => number): Movement => ({ ms: seconds * 1000, at: (u) => at(u * seconds) });

export const motion = {
  /** The shop hops, lands with a small squash, and its awning settles after it. */
  shop: {
    hop: timed(1.8, (t) => -9 * bump((t - 0.1) / 0.38)),
    squash: timed(1.8, (t) => 1 - 0.07 * bump((t - 0.48) / 0.16)),
    flap: timed(1.8, (t) => 1 + 0.16 * bump((t - 0.5) / 0.2) - 0.06 * bump((t - 0.7) / 0.18)),
  },
  /** The motorcycle rides where it stands: it shakes, its box bounces and the wind goes by. */
  courier: {
    bob: timed(0.32, (t) => -1.6 * Math.abs(Math.sin((Math.PI * t) / 0.32))),
    box: timed(0.42, (t) => -4.5 * Math.abs(Math.sin((Math.PI * (t - 0.08)) / 0.42))),
    /** One line of wind, from where it starts (0) to where it is gone (1). `late` sets it behind the first. */
    wind: (late: number): Movement => ({ ms: 550, at: (u) => (u + late) % 1 }),
  },
  /** The two signs point outwards. */
  admin: {
    nudge: timed(1.6, (t) => 9 * bump((t - 0.1) / 0.42) - 3 * bump((t - 0.52) / 0.22)),
  },
};

/** The movement as the points `Animated` draws between. */
export function points(movement: Movement, scale: (value: number) => number = (v) => v, steps = 60) {
  const inputRange = Array.from({ length: steps + 1 }, (_, i) => i / steps);
  return { inputRange, outputRange: inputRange.map((u) => scale(movement.at(u))) };
}
