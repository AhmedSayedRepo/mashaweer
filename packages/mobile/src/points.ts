/**
 * Gets the courier's positions to the server through bad network. A point goes out right away;
 * when that fails it is kept on the phone and sent later with the time it was taken.
 */
export type Point = { lat: number; lng: number; at: string };
/** `offline`: no answer, try again later. `refused`: the server said no, so it never will be taken. */
export type SendResult = 'ok' | 'offline' | 'refused';

type Deps = {
  /** The signed-in courier's id, null when signed out, undefined when the session can't be renewed right now. */
  user: () => Promise<string | null | undefined>;
  sendLive: (p: Point) => Promise<SendResult>;
  sendLate: (ps: Point[]) => Promise<SendResult>;
  load: () => Promise<string | null>;
  save: (value: string | null) => Promise<void>;
};
type Saved = { user: string; points: Point[] };

/** About 4 hours of points while carrying an order. */
const MAX_KEPT = 1000;
/** save_my_locations takes at most 500. */
const BATCH = 500;

export function createPointSender(deps: Deps) {
  let saved: Saved | null = null;
  let loaded = false;
  let lastUser: string | null = null;
  // One point at a time, so two that arrive together don't overwrite each other's saved list.
  let last: Promise<unknown> = Promise.resolve();

  async function keep(next: Saved | null) {
    saved = next;
    await deps.save(next ? JSON.stringify(next) : null);
  }

  async function handle(p: Point) {
    const known = await deps.user();
    if (!loaded) {
      try {
        saved = JSON.parse((await deps.load()) ?? 'null') as Saved | null;
      } catch {
        saved = null;
      }
      loaded = true;
    }
    const user = known === undefined ? (saved?.user ?? lastUser) : known;
    lastUser = user;
    // Someone else signed in on this phone (or nobody): those points are not theirs to send.
    if (saved && saved.user !== user) await keep(null);
    if (!user) return;

    if (known === undefined || (await deps.sendLive(p)) === 'offline') {
      await keep({ user, points: [...(saved?.points ?? []), p].slice(-MAX_KEPT) });
      return;
    }
    while (saved) {
      if ((await deps.sendLate(saved.points.slice(0, BATCH))) === 'offline') return;
      const rest: Point[] = saved.points.slice(BATCH);
      await keep(rest.length ? { user, points: rest } : null);
    }
  }

  return {
    add(p: Point): Promise<void> {
      const run = last.then(() => handle(p));
      last = run.catch(() => {});
      return run;
    },
  };
}
