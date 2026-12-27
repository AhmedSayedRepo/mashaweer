'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect } from 'react';

/**
 * Every load reads the whole network from the database. While someone is using the page it is read every
 * 20 seconds, and once a minute when it is left open and alone. Reports add up every order, and each load
 * of a courier's page signs new links for the ID photos: once a minute for those.
 */
const seconds = (path: string) => (path === '/reports' || path.startsWith('/couriers/') ? 60 : 20);
const IDLE_MS = 5 * 60_000;

/** Someone is filling in a form (the search box is not one): leave the page alone until they are done. */
const typing = () => !!document.activeElement?.matches('input:not([type=search]), textarea, select');

/** Re-renders the page on its own, and on coming back to the tab, so every page stays current. */
export function AutoRefresh() {
  const router = useRouter();
  const every = seconds(usePathname());
  useEffect(() => {
    let touchedAt = Date.now();
    let readAt = Date.now();
    const refresh = () => {
      // Offline, a refresh would replace the page with the browser's error page.
      if (document.visibilityState !== 'visible' || !navigator.onLine || typing()) return;
      readAt = Date.now();
      router.refresh();
    };
    const tick = () => {
      const idle = Date.now() - touchedAt >= IDLE_MS;
      if (!idle || Date.now() - readAt >= 60_000) refresh();
    };
    const touched = () => {
      touchedAt = Date.now();
    };
    const id = setInterval(tick, every * 1000);
    const touches = ['pointerdown', 'pointermove', 'keydown', 'scroll'] as const;
    for (const t of touches) window.addEventListener(t, touched, { passive: true });
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearInterval(id);
      for (const t of touches) window.removeEventListener(t, touched);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [router, every]);
  return null;
}
