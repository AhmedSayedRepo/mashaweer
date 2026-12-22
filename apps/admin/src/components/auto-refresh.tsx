'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect } from 'react';

/** Reports add up every order, and each load of a courier's page signs new links for the ID photos. */
const seconds = (path: string) => (path === '/reports' || path.startsWith('/couriers/') ? 60 : 10);

/** Someone is filling in a form (the search box is not one): leave the page alone until they are done. */
const typing = () => !!document.activeElement?.matches('input:not([type=search]), textarea, select');

/** Re-renders the page every few seconds, and on coming back to the tab, so every page stays current on its own. */
export function AutoRefresh() {
  const router = useRouter();
  const every = seconds(usePathname());
  useEffect(() => {
    const refresh = () => {
      // Offline, a refresh would replace the page with the browser's error page.
      if (document.visibilityState === 'visible' && navigator.onLine && !typing()) router.refresh();
    };
    const id = setInterval(refresh, every * 1000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [router, every]);
  return null;
}
