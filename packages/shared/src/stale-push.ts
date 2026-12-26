/**
 * A "go and get this order" notification can reach a courier's phone minutes after it was sent,
 * when there is nothing left to get. The phone notes which pickups are behind it and drops those.
 */

export type PickupRow = { id: string; mine: boolean; status: string; accepted_at?: string | null };

/** One time an order was given to this courier: given again, it is a new one. */
export type Assignment = { id: string; accepted: number };

/** The data a push about an order carries. */
export type OrderPushData = { order_id?: unknown; status?: unknown; event?: unknown; accepted?: unknown };

/** Whole seconds, as the server puts them in the push. */
function seconds(at: string | null | undefined): number {
  const t = at ? Date.parse(at.replace(/\.\d+/, '')) : NaN;
  return Number.isFinite(t) ? Math.floor(t / 1000) : 0;
}

export const assignmentKey = (a: Assignment) => `${a.id}:${a.accepted}`;

/** The courier's own orders there is no longer anything to go and get for: picked up, or no longer theirs. */
export function finishedPickups(before: readonly PickupRow[] | null, now: readonly PickupRow[]): Assignment[] {
  const mine = new Map(now.filter((o) => o.mine).map((o) => [o.id, o]));
  const done = new Map<string, Assignment>();
  const add = (o: PickupRow) => done.set(o.id, { id: o.id, accepted: seconds(o.accepted_at) });
  for (const o of mine.values()) {
    if (o.status !== 'picked_up') continue;
    const was = before?.find((p) => p.id === o.id);
    if (!was?.mine || was.status !== 'picked_up') add(o);
  }
  for (const p of before ?? []) if (p.mine && !mine.has(p.id)) add(p);
  return [...done.values()];
}

/** Whether a push gives the courier an order whose pickup is already behind them. */
export function isStaleAssignment(data: OrderPushData | null | undefined, done: ReadonlySet<string>): boolean {
  if (data?.event !== 'assigned' || typeof data.order_id !== 'string') return false;
  return done.has(assignmentKey({ id: data.order_id, accepted: Number(data.accepted) || 0 }));
}

/** Whether a notification still in the shade asks the courier to go and get a finished pickup. */
export function asksForPickup(data: OrderPushData | null | undefined, done: Assignment): boolean {
  if (data?.order_id !== done.id) return false;
  return data.status === 'requested' || isStaleAssignment(data, new Set([assignmentKey(done)]));
}
