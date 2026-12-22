'use client';

import { useEffect } from 'react';
import { toShown } from '@/components/error-report';
import { reportBrowserError } from '../actions';

/** Shown in place of a page that broke. Errors from the server (they carry a digest) are already logged there. */
export default function PageError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    if (error instanceof Error && 'digest' in error) return;
    reportBrowserError(toShown(error), location.pathname).catch(() => {});
  }, [error]);
  return (
    <section className="panel log-broken" role="alert">
      <h1>الصفحة دي حصلت فيها مشكلة</h1>
      <p className="muted">المشكلة اتسجّلت في السجل. جرّب تفتحها تاني.</p>
      <button className="btn btn-primary" onClick={() => retry()}>
        جرّب تاني
      </button>
    </section>
  );
}
