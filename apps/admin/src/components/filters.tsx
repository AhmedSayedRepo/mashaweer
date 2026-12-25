import { Search } from 'lucide-react';
import Link from 'next/link';

export type FilterTab = { value: string; label: string; count: number };

/** Status tabs plus a name search. Both live in the URL, so a filtered list can be shared or refreshed. */
export function ListFilters({
  base,
  tabs,
  status,
  q,
  searchLabel,
  keep,
}: {
  base: string;
  tabs: FilterTab[];
  status: string;
  q: string;
  searchLabel: string;
  /** What else the address holds and every tab and search keeps, e.g. the days shown. */
  keep?: Record<string, string>;
}) {
  const href = (s: string) => {
    const p = new URLSearchParams(keep);
    if (s !== 'all') p.set('status', s);
    if (q) p.set('q', q);
    const qs = p.toString();
    return qs ? `${base}?${qs}` : base;
  };
  return (
    <div className="filters">
      <nav aria-label="فلترة بالحالة" className="tabs">
        {tabs.map((t) => (
          <Link key={t.value} href={href(t.value)} aria-current={t.value === status ? 'page' : undefined}>
            {t.label}
            <span className="tab-count num">{t.count}</span>
          </Link>
        ))}
      </nav>
      <form role="search" className="search" action={base}>
        {status !== 'all' && <input type="hidden" name="status" value={status} />}
        {Object.entries(keep ?? {}).map(([k, v]) => (
          <input key={k} type="hidden" name={k} value={v} />
        ))}
        <Search aria-hidden="true" size={16} />
        <input type="search" name="q" defaultValue={q} placeholder={searchLabel} aria-label={searchLabel} />
      </form>
    </div>
  );
}

export function matches(q: string, ...fields: (string | null | undefined)[]) {
  if (!q) return true;
  const needle = q.trim().toLowerCase();
  return fields.some((f) => f?.toLowerCase().includes(needle));
}
