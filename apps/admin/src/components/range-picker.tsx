import { addDays, reportRanges, type ReportRange } from '@mashaweer/shared';
import Link from 'next/link';

export type RangeParams = { range?: string; from?: string; to?: string };

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Reads ?range=7d or ?from=…&to=… into a date range; defaults to the last 7 days. */
export function resolveRange(params: RangeParams, today: string): ReportRange {
  const { from, to } = params;
  if (from && to && DAY.test(from) && DAY.test(to) && from <= to && to <= today && from >= addDays(to, -366)) {
    return { key: 'custom', label: 'فترة مخصوصة', from, to };
  }
  const ranges = reportRanges(today);
  return ranges.find((r) => r.key === params.range) ?? ranges.find((r) => r.key === '7d')!;
}

/** Quick ranges as tabs, plus a from/to form for any other period. */
export function RangePicker({ base, current, today }: { base: string; current: ReportRange; today: string }) {
  return (
    <div className="filters range-picker">
      <nav className="tabs" aria-label="الفترة">
        {reportRanges(today).map((r) => (
          <Link key={r.key} href={`${base}?range=${r.key}`} aria-current={current.key === r.key ? 'page' : undefined}>
            {r.label}
          </Link>
        ))}
      </nav>
      <form className="range-form" action={base}>
        <label>
          <span className="field-label">من</span>
          <input type="date" name="from" defaultValue={current.from} max={today} required />
        </label>
        <label>
          <span className="field-label">لحد</span>
          <input type="date" name="to" defaultValue={current.to} max={today} required />
        </label>
        <button className="btn btn-quiet btn-sm">اعرض</button>
      </form>
    </div>
  );
}
