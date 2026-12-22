import { useCallback, useEffect, useState } from 'react';
import { useAuth } from './auth';
import { logError } from './log';

/**
 * Loads data for the signed-in user. `data` is undefined while loading, null when signed out
 * or when the loader finds nothing. `refresh()` loads again.
 */
export function useLoad<T>(loader: (userId: string) => Promise<T | null>) {
  const { session } = useAuth();
  const userId = session?.user.id ?? null;
  const [result, setResult] = useState<{ key: string; data: T | null } | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!userId) return;
    let live = true;
    const key = `${userId}:${version}`;
    loader(userId).then(
      (data) => {
        if (live) setResult({ key, data });
      },
      (e) => logError('error.load', e),
    );
    return () => {
      live = false;
    };
    // loader is expected to be a module-level function
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, version]);

  const refresh = useCallback(() => setVersion((v) => v + 1), []);
  const data = !userId ? null : result?.key === `${userId}:${version}` ? result.data : undefined;
  return { data, loading: data === undefined, refresh };
}
