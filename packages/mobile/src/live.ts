import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking } from 'react-native';
import { useAuth } from './auth';
import { getSupabase } from './supabase';

/**
 * Loads a list and keeps it fresh: reloads when a watched table changes (Supabase Realtime,
 * which respects RLS), every `pollMs` as a fallback, and when the app comes back to the
 * foreground. Unlike useLoad, the previous data stays on screen while it reloads.
 */
export function useLiveList<T>(
  loader: () => Promise<T[]>,
  opts: { tables: string[]; channel: string; pollMs?: number },
) {
  const { session } = useAuth();
  const userId = session?.user.id ?? null;
  const [items, setItems] = useState<T[] | null>(null);
  const [error, setError] = useState(false);
  const loaderRef = useRef(loader);
  loaderRef.current = loader;

  const reload = useCallback(async () => {
    try {
      setItems(await loaderRef.current());
      setError(false);
    } catch {
      setError(true);
    }
  }, []);

  const tablesKey = opts.tables.join(',');
  useEffect(() => {
    if (!userId) return;
    reload();
    const supabase = getSupabase();
    let channel = supabase.channel(`${opts.channel}:${userId}`);
    for (const table of tablesKey.split(',')) {
      channel = channel.on('postgres_changes', { event: '*', schema: 'public', table }, () => {
        reload();
      });
    }
    channel.subscribe();
    const timer = setInterval(reload, opts.pollMs ?? 30000);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') reload();
    });
    return () => {
      clearInterval(timer);
      sub.remove();
      supabase.removeChannel(channel);
    };
  }, [userId, tablesKey, opts.channel, opts.pollMs, reload]);

  return { items, error, reload };
}

/** Opens the phone dialer. */
export function callPhone(phone: string) {
  Linking.openURL(`tel:${phone.replace(/[^\d+]/g, '')}`);
}

/** Opens Google Maps (or the default maps app) with directions to a point. */
export function openDirections(lat: number, lng: number) {
  Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=driving`);
}
