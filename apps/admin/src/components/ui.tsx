import { toLocalEgyptPhone } from '@mashaweer/shared';
import type { ReactNode } from 'react';

/** A zone written the way Cairo writes its streets: white lettering on an enamel-blue plaque. */
export function ZoneSign({ name }: { name?: string | null }) {
  if (!name) return <span className="muted">—</span>;
  return <span className="zone-sign">{name}</span>;
}

export function Phone({ value }: { value?: string | null }) {
  if (!value) return <span className="muted">—</span>;
  return (
    <bdi dir="ltr" className="num">
      {toLocalEgyptPhone(value)}
    </bdi>
  );
}

type Tone = 'ok' | 'warn' | 'bad' | 'none' | 'info';

export function Badge({ tone, children }: { tone: Tone; children: ReactNode }) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}

export const SHOP_STATUS = {
  pending: { label: 'مستني موافقة', tone: 'warn' },
  active: { label: 'مفعّل', tone: 'ok' },
  suspended: { label: 'موقوف', tone: 'bad' },
} as const;

export const COURIER_STATUS = {
  pending: { label: 'مستني موافقة', tone: 'warn' },
  approved: { label: 'مفعّل', tone: 'ok' },
  suspended: { label: 'موقوف', tone: 'bad' },
} as const;

/** A page title with one quiet line under it, and the page's actions on the far side. */
export function PageHeader({ title, meta, children }: { title: string; meta?: ReactNode; children?: ReactNode }) {
  return (
    <header className="page-header">
      <div className="page-title">
        <h1>{title}</h1>
        {meta && <p className="page-meta">{meta}</p>}
      </div>
      {children}
    </header>
  );
}

export function LoadError({ show }: { show: boolean }) {
  if (!show) return null;
  return (
    <p role="alert" className="banner banner-bad">
      في بيانات ما اتحمّلتش. حدّث الصفحة، ولو فضلت المشكلة اتأكد من الاتصال بـ Supabase.
    </p>
  );
}
