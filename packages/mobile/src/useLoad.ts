import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { useAuth } from './auth';
import { logError } from './log';

/** The last answer, and which question it belongs to. */
export type Loaded<T> = { userId: string; version: number; data: T | null };

/** What a screen can show now. `latest` keeps the previous answer while it loads again. */
export function loadView<T>(result: Loaded<T> | null, userId: string | null, version: number) {
  if (!userId) return { data: null, latest: null, refreshing: false };
  const mine = result?.userId === userId ? result : null;
  const done = mine?.version === version;
  return { data: done ? mine.data : undefined, latest: mine ? mine.data : undefined, refreshing: !!mine && !done };
}

/** Loading again failed: the previous answer of the same account still stands. */
export function settleFailed<T>(prev: Loaded<T> | null, userId: string, version: number): Loaded<T> | null {
  return prev?.userId === userId ? { ...prev, version } : null;
}

/**
 * Loads data for the signed-in user. `data` is undefined while loading, null when signed out
 * or when the loader finds nothing. `refresh()` loads again; use `latest` instead of `data` to
 * keep the previous answer on screen meanwhile.
 */
export function useLoad<T>(loader: (userId: string) => Promise<T | null>) {
  const { session } = useAuth();
  const userId = session?.user.id ?? null;
  const [result, setResult] = useState<Loaded<T> | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!userId) return;
    let live = true;
    loader(userId).then(
      (data) => {
        if (live) setResult({ userId, version, data });
      },
      (e) => {
        logError('error.load', e);
        if (live) setResult((prev) => settleFailed(prev, userId, version));
      },
    );
    return () => {
      live = false;
    };
    // loader is expected to be a module-level function
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, version]);

  const refresh = useCallback(() => setVersion((v) => v + 1), []);
  const view = loadView(result, userId, version);
  return { ...view, loading: view.data === undefined, refresh };
}

/** Loads again by itself: every `everyMs` while the app is on screen, and on coming back to it. */
export function useAutoRefresh(refresh: () => void, everyMs = 10_000) {
  useEffect(() => {
    const timer = setInterval(() => {
      // The courier's app keeps running in the background during a shift; nobody is looking then.
      if (AppState.currentState === 'active') refresh();
    }, everyMs);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') refresh();
    });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [refresh, everyMs]);
}
