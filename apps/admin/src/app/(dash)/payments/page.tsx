import { cairoToday, formatEgp, PAYMENT_METHOD_AR } from '@mashaweer/shared';
import Link from 'next/link';
import { Badge, LoadError, PageHeader } from '@/components/ui';
import { RangePicker, resolveRange, type RangeParams } from '@/components/range-picker';
import { loadPayments } from '@/lib/data';
import { formatDate } from '@/lib/format';

type Params = Promise<RangeParams & { kind?: string }>;

export default async function PaymentsPage({ searchParams }: { searchParams: Params }) {
  const today = cairoToday();
  const params = await searchParams;
  const range = resolveRange(params, today);
  const { rows, error } = await loadPayments(range.from, range.to);
  const kind = params.kind === 'subscription' || params.kind === 'day_pass' ? params.kind : 'all';
  const shown = kind === 'all' ? rows : rows.filter((r) => r.kind === kind);
  const sum = (k?: string) => rows.filter((r) => !k || r.kind === k).reduce((a, r) => a + r.amount, 0);
  const keep = range.key === 'custom' ? `from=${range.from}&to=${range.to}` : `range=${range.key}`;
  const period = range.from === range.to ? formatDate(range.from) : `${formatDate(range.from)} لحد ${formatDate(range.to)}`;

  return (
    <>
      <PageHeader title="المدفوعات" meta={period} />
      <RangePicker base="/payments" current={range} today={today} />
      <LoadError show={!!error} />

      <dl className="summary">
        {[
          ['all', 'إجمالي اللي اتحصّل', sum()],
          ['subscription', 'اشتراكات المحلات', sum('subscription')],
          ['day_pass', 'رسوم الطيارين', sum('day_pass')],
        ].map(([k, label, value]) => (
          <div key={k} className="tap">
            <dd className="summary-text">{formatEgp(value as number)}</dd>
            <dt>
              <Link className="tap-link" href={`/payments?${keep}${k === 'all' ? '' : `&kind=${k}`}`}>
                {label}
              </Link>
            </dt>
          </div>
        ))}
      </dl>

      <nav className="tabs" aria-label="النوع">
        {[
          ['all', 'الكل', rows.length],
          ['subscription', 'اشتراكات', rows.filter((r) => r.kind === 'subscription').length],
          ['day_pass', 'رسوم يومية', rows.filter((r) => r.kind === 'day_pass').length],
        ].map(([k, label, n]) => (
          <Link key={k} href={`/payments?${keep}${k === 'all' ? '' : `&kind=${k}`}`} aria-current={kind === k ? 'page' : undefined}>
            {label} <span className="tab-count">{n}</span>
          </Link>
        ))}
      </nav>

      <div className="panel table-panel">
        <table className="data">
          <thead>
            <tr>
              <th scope="col">اليوم</th>
              <th scope="col">النوع</th>
              <th scope="col">مين</th>
              <th scope="col">المبلغ</th>
              <th scope="col">الطريقة</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={`${r.kind}-${r.id}`}>
                <td data-label="اليوم">{formatDate(r.day)}</td>
                <td data-label="النوع">
                  <Badge tone={r.kind === 'subscription' ? 'info' : 'none'}>{r.kind === 'subscription' ? 'اشتراك محل' : 'رسوم يوم'}</Badge>
                </td>
                <td data-label="مين">
                  <Link className="row-title" href={r.kind === 'subscription' ? `/shops/${r.whoId}` : `/couriers/${r.whoId}`}>
                    {r.who}
                  </Link>
                  {r.note && <div className="muted row-sub">{r.note}</div>}
                </td>
                <td data-label="المبلغ" className="num">
                  {formatEgp(r.amount)}
                </td>
                <td data-label="الطريقة">{PAYMENT_METHOD_AR[r.method] ?? r.method}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {shown.length === 0 && <p className="table-empty">مفيش مدفوعات متسجّلة في الفترة دي.</p>}
      </div>
    </>
  );
}
