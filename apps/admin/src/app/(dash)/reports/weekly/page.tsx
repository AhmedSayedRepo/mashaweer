import { cairoToday, tr, weeklyFigures } from '@mashaweer/shared';
import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { LoadError, PageHeader } from '@/components/ui';
import { loadWeekly } from '@/lib/data';
import { formatDate } from '@/lib/format';

const NAMES = ['الأسبوع ده', 'اللي فات', 'من أسبوعين', 'من 3 أسابيع'];

/** The campaign's numbers, week by week, the newest first. */
export default async function WeeklyPage() {
  const { weekly, error } = await loadWeekly();
  const weeks = weekly?.weeks ?? [];
  const figures = weeks.map((w) => weeklyFigures(w));
  const current = weeks[0];
  return (
    <>
      <PageHeader title="أرقام الأسبوع" meta="الأسبوع بيبدأ السبت">
        <Link className="btn btn-quiet" href="/reports">
          <ArrowRight size={18} aria-hidden />
          التقارير
        </Link>
      </PageHeader>
      <LoadError show={!!error} />
      {current && (
        <section className="panel table-panel" aria-label="أرقام الأسبوع">
          <table className="data">
            <thead>
              <tr>
                <th scope="col">الرقم</th>
                <th scope="col">الهدف</th>
                {weeks.map((w, i) => (
                  <th scope="col" key={w.from}>
                    {NAMES[i]}
                    <div className="muted row-sub">
                      {formatDate(w.from)} - {formatDate(w.to)}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {figures[0]!.map((f, row) => (
                <tr key={f.key}>
                  <td data-label="الرقم">
                    <span className="row-title">{f.label}</span>
                  </td>
                  <td data-label="الهدف">{f.target ?? <span className="muted">—</span>}</td>
                  {figures.map((week, i) => (
                    <td data-label={NAMES[i]} className="num" key={weeks[i]!.from}>
                      {week[row]!.value}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {current.counted_to < current.to && current.counted_to < cairoToday() && (
            <p className="muted table-note">{tr('محلات كل يوم متحسبة لحد {0}.', formatDate(current.counted_to))}</p>
          )}
          <p className="muted table-note">{tr('الورديات بتتسجّل من {0}. قبل كده مش متسجّلة.', formatDate(weekly!.shifts_since))}</p>
        </section>
      )}
    </>
  );
}
