/**
 * A shift can end while the app is off the screen (the office ends it, or the account is suspended).
 * The screens that stop the location tracker are not running then, so the tracker asks for itself.
 */
export type ShiftNow = { onShift: boolean; carrying: boolean };

/** How often the background tracker asks: seldom enough to cost next to nothing. */
export const SHIFT_CHECK_MS = 5 * 60_000;

/** `read` gives null when the server can't say (no network, no session): tracking goes on then. */
export function createShiftWatch(read: () => Promise<ShiftNow | null>, now: () => number = Date.now) {
  let checkedAt: number | null = null;

  /** True only when the server says there is nothing left to report: off shift and no order in hand. */
  async function over(): Promise<boolean> {
    const shift = await read().catch(() => null);
    return !!shift && !shift.onShift && !shift.carrying;
  }

  return {
    over,
    /** The same, at most once every SHIFT_CHECK_MS; false in between. */
    async overIfDue(): Promise<boolean> {
      if (checkedAt !== null && now() - checkedAt < SHIFT_CHECK_MS) return false;
      checkedAt = now();
      return over();
    },
  };
}
