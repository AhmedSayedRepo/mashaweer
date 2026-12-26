import type { Release, ReleaseApp } from '@mashaweer/shared';
import { tr } from '@mashaweer/shared';

/** What the person already knows about: the newest release, and the version that was running. */
export type Seen = { n: number; updateId: string | null };

/** For an update with no notes of its own for this app. */
export const SMALL_FIXES = tr('تصليحات وتحسينات صغيرة.');

/** The releases that have something for this app. */
export function releaseNotes(app: ReleaseApp, releases: Release[]) {
  return releases.flatMap((r) => (r[app]?.length ? [{ n: r.n, date: r.date, items: r[app] }] : []));
}

/**
 * What to say after opening the app: null when it was not updated, otherwise the new things.
 * `embedded` is true when the installed file itself runs, without a downloaded update.
 */
export function whatsNew({ seen, updateId, embedded, app, releases }: { seen: Seen | null; updateId: string | null; embedded: boolean; app: ReleaseApp; releases: Release[] }): string[] | null {
  if (!seen && embedded) return null;
  const items = releaseNotes(app, releases)
    .filter((r) => r.n > (seen?.n ?? 0))
    .flatMap((r) => r.items);
  if (items.length) return items;
  return seen && seen.updateId !== updateId ? [SMALL_FIXES] : null;
}
