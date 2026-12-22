'use client';

import { useEffect } from 'react';
import { reportBrowserError } from '@/app/actions';

type Shown = { message: string; stack?: string };
export const toShown = (e: unknown): Shown => (e instanceof Error ? { message: `${e.name}: ${e.message}`, stack: e.stack } : { message: String(e) });

/** Sends errors that happen in the admin's browser to the log. Rendered once in the dashboard's layout. */
export function BrowserErrors() {
  useEffect(() => {
    let left = 5;
    const report = (e: unknown) => {
      if (left-- > 0) reportBrowserError(toShown(e), location.pathname).catch(() => {});
    };
    const onError = (e: ErrorEvent) => report(e.error ?? e.message);
    const onRejection = (e: PromiseRejectionEvent) => report(e.reason);
    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onRejection);
    return () => {
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onRejection);
    };
  }, []);
  return null;
}
