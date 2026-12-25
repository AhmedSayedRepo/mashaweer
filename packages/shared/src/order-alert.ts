/** When the courier app puts a new order over the whole screen, and for how long. */

export type AlertOrder = { id: string; mine: boolean; offer_until?: string | null; requested_at: string };

/** For an order that isn't this courier's alone, or whose offer time is unknown. */
export const ALERT_SECONDS = 45;

/**
 * The one order worth ringing for among those that weren't on the boards before: one offered to this
 * courier alone comes first, then the newest. The first board rings for nothing (`seen` is null): it
 * is what the courier finds when they open the app.
 */
export function pickAlert(seen: ReadonlySet<string> | null, board: readonly AlertOrder[]): string | null {
  if (!seen) return null;
  const fresh = board.filter((o) => !o.mine && !seen.has(o.id));
  fresh.sort((a, b) => Number(!!b.offer_until) - Number(!!a.offer_until) || Date.parse(b.requested_at) - Date.parse(a.requested_at));
  return fresh[0]?.id ?? null;
}

/** How long the alert stays up: the rest of the courier's own offer, or ALERT_SECONDS. */
export function alertSeconds(offerUntil: string | null | undefined, now: number): number {
  const left = offerUntil ? Math.ceil((Date.parse(offerUntil) - now) / 1000) : NaN;
  // A phone whose clock is off must not close the alert at once, or keep it for an hour.
  return left >= 5 && left <= 60 ? left : ALERT_SECONDS;
}
