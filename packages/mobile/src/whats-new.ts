import type { Release, ReleaseApp } from '@mashaweer/shared';

/** What the person already knows about: the newest release, and the version that was running. */
export type Seen = { n: number; updateId: string | null };

/** The releases that have something for this app. */
export function releaseNotes(app: ReleaseApp, releases: Release[]) {
  return releases.flatMap((r) => (r[app]?.length ? [{ n: r.n, date: r.date, items: r[app] }] : []));
}

/**
 * What to say after opening the app: null when it was not updated, otherwise the new things, which
 * can be none. `embedded` is true when the installed file itself runs, without a downloaded update.
 */
export function whatsNew({ seen, updateId, embedded, app, releases }: { seen: Seen | null; updateId: string | null; embedded: boolean; app: ReleaseApp; releases: Release[] }): string[] | null {
  if (!seen && embedded) return null;
  const items = releaseNotes(app, releases)
    .filter((r) => r.n > (seen?.n ?? 0))
    .flatMap((r) => r.items);
  return items.length || (seen && seen.updateId !== updateId) ? items : null;
}
