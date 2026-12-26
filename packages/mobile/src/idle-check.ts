import type { AutoLogout } from '@mashaweer/shared';

type Questions = {
  /** Whether this setting signs the person out now. */
  due: (setting: AutoLogout | null) => boolean;
  /** The setting this phone read last; undefined when it never read one. */
  known: AutoLogout | null | undefined;
  /** On shift, as far as this phone knows (noteWorking). */
  atWork: boolean;
  /** The setting now; undefined without an answer. */
  ask: () => Promise<AutoLogout | null | undefined>;
  /** In the middle of work, asked of the server. Throws without an answer. */
  busy: () => Promise<boolean>;
};

/**
 * What to do with someone who may have been away too long. `unknown`: nobody could say, so they are
 * neither signed out nor let in. A phone that knows the setting leaves them alone needs no answer.
 */
export async function idleCheck(q: Questions): Promise<'in' | 'out' | 'unknown'> {
  const asked = await q.ask().catch(() => undefined);
  const setting = asked === undefined ? q.known : asked;
  if (setting === undefined) return q.atWork ? 'in' : 'unknown';
  if (!q.due(setting)) return 'in';
  try {
    return (await q.busy()) ? 'in' : 'out';
  } catch {
    return q.atWork ? 'in' : 'unknown';
  }
}
