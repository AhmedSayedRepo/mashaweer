import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { AppState, Linking } from 'react-native';
import { useAuth } from './auth';
import { coalesce } from './coalesce';
import { logError, logEvent, logStep } from './log';
import { getSupabase } from './supabase';

/**
 * Live updates dropping out explains "the order didn't change on my screen". Off the screen it is
 * not a problem: Android slows the app's timers, the socket misses its heartbeat, closes and joins
 * again, so it is only kept as a step before the next real problem.
 */
export function logChannel(channel: string, status: string, error?: Error) {
  // Track screens put the order's id in the channel name.
  const name = channel.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/i, '#');
  const dropped = status === 'CHANNEL_ERROR' || status === 'TIMED_OUT';
  if (dropped && AppState.currentState === 'active') logEvent('warn', 'live.disconnected', `${name}: ${error?.message ?? status}`);
  else logStep(`live ${name} ${status}`);
}

/** A failed call is already logged by the Supabase client; this is for bugs in our own loading code. */
export function logLoadError(channel: string, error: unknown) {
  if (error instanceof Error && !('code' in error) && !/network|fetch/i.test(error.message)) logError('error.load', error, { channel });
}

let opened = 0;
/**
 * A channel name nobody holds yet. Supabase gives back the open channel when a name is used again,
 * and refuses new listeners on it: opening a courier's page from one of their orders, on top of the
 * same courier's page, crashed the admin app.
 */
export function liveTopic(...parts: string[]) {
  opened += 1;
  return [...parts, opened].join(':');
}

/**
 * Loads a list and keeps it fresh: reloads when a watched table changes (Supabase Realtime,
 * which respects RLS), every `pollMs` as a fallback, and when the app comes back to the
 * foreground. Unlike useLoad, the previous data stays on screen while it reloads.
 */
export function useLiveList<T>(
  loader: () => Promise<T[]>,
  /** `onScreenOnly`: no fallback polls while the app is not on the screen, for figures only a reader needs. */
  opts: { tables: string[]; channel: string; pollMs?: number; onScreenOnly?: boolean },
) {
  const { session } = useAuth();
  const userId = session?.user.id ?? null;
  const [items, setItems] = useState<T[] | null>(null);
  const [error, setError] = useState(false);
  const loaderRef = useRef(loader);
  const loadedAt = useRef(0);
  loaderRef.current = loader;

  const channelName = opts.channel;
  // Two screens that are open together may watch the same list, and a channel can be joined only once.
  const instance = useId();
  const reload = useCallback(async () => {
    loadedAt.current = Date.now();
    try {
      setItems(await loaderRef.current());
      setError(false);
    } catch (e) {
      logLoadError(channelName, e);
      setError(true);
    }
  }, [channelName]);

  const tablesKey = opts.tables.join(',');
  useEffect(() => {
    if (!userId) return;
    reload();
    const supabase = getSupabase();
    let channel = supabase.channel(`${opts.channel}:${userId}:${instance}`);
    const changed = coalesce(() => void reload(), 3000);
    for (const table of tablesKey.split(',')) {
      channel = channel.on('postgres_changes', { event: '*', schema: 'public', table }, changed.call);
    }
    channel.subscribe((status, error) => logChannel(opts.channel, status, error));
    const timer = setInterval(() => {
      // In the background (a courier's shift) nobody is looking: ask less, to save the battery.
      const due = !opts.onScreenOnly && Date.now() - loadedAt.current >= 30000;
      if (AppState.currentState === 'active' || due) reload();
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
  }, [userId, tablesKey, opts.channel, opts.pollMs, opts.onScreenOnly, instance, reload]);

  return { items, error, reload };
}

/** Opens the phone dialer. */
export function callPhone(phone: string) {
  logEvent('info', 'open_dialer');
  Linking.openURL(`tel:${phone.replace(/[^\d+]/g, '')}`).catch((e) => logError('error.open_dialer', e));
}

/** Opens Google Maps (or the default maps app) with directions to a point. */
export function openDirections(lat: number, lng: number) {
  logEvent('info', 'open_maps');
  Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=driving`).catch((e) =>
    logError('error.open_maps', e),
  );
}
