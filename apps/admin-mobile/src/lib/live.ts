import { coalesce, getSupabase, liveTopic, logChannel, logLoadError, useAuth } from '@mashaweer/mobile';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

/**
 * Loads one value and keeps it fresh: reloads when a watched table changes (Supabase Realtime),
 * every `pollMs` as a fallback, and when the app comes back to the foreground. The last good value
 * stays on screen while it reloads, and `error` turns true only when a load fails.
 */
export function useLive<T>(
  loader: () => Promise<T>,
  /** `gapMs`: live changes reload no more often than this; the first one at once. */
  opts: { tables: string[]; channel: string; pollMs?: number; key?: string; gapMs?: number },
) {
  const { session } = useAuth();
  const userId = session?.user.id ?? null;
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const loaderRef = useRef(loader);
  const loadedAt = useRef(0);
  // Declared before the loading effect, so a new loader (a new key) is in place when that effect runs.
  useEffect(() => {
    loaderRef.current = loader;
  });

  const channelName = opts.channel;
  const reload = useCallback(async () => {
    loadedAt.current = Date.now();
    try {
      setData(await loaderRef.current());
      setError(false);
    } catch (e) {
      logLoadError(channelName, e);
      setError(true);
    }
  }, [channelName]);

  /** Pull-to-refresh: shows the spinner until the load ends. */
  const refresh = useCallback(async () => {
    setRefreshing(true);
    await reload();
    setRefreshing(false);
  }, [reload]);

  const tablesKey = opts.tables.join(',');
  useEffect(() => {
    if (!userId) return;
    reload();
    const supabase = getSupabase();
    let channel = supabase.channel(liveTopic(opts.channel, userId, opts.key ?? ''));
    const changed = coalesce(() => void reload(), opts.gapMs ?? 3000);
    for (const table of tablesKey.split(',').filter(Boolean)) {
      channel = channel.on('postgres_changes', { event: '*', schema: 'public', table }, changed.call);
    }
    channel.subscribe((status, error) => logChannel(opts.channel, status, error));
    const timer = setInterval(() => {
      // In the background (a courier's shift) nobody is looking: ask less, to save the battery.
      if (AppState.currentState === 'active' || Date.now() - loadedAt.current >= 30000) reload();
    }, opts.pollMs ?? 30000);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') reload();
    });
    return () => {
      clearInterval(timer);
      changed.stop();
      sub.remove();
      supabase.removeChannel(channel);
    };
  }, [userId, tablesKey, opts.channel, opts.pollMs, opts.key, opts.gapMs, reload]);

  return { data, error, reload, refresh, refreshing };
}
