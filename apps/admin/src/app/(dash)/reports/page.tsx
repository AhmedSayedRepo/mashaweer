import { cairoToday } from '@mashaweer/shared';
import { ReportView } from '@/components/report-view';
import { LoadError, PageHeader } from '@/components/ui';
import { RangePicker, resolveRange, type RangeParams } from '@/components/range-picker';
import { CalendarDays, Download } from 'lucide-react';
import Link from 'next/link';
import { loadReport } from '@/lib/data';
import { formatDate } from '@/lib/format';

export default async function ReportsPage({ searchParams }: { searchParams: Promise<RangeParams> }) {
  const today = cairoToday();
  const range = resolveRange(await searchParams, today);
  const { report, error } = await loadReport(range.from, range.to);
  const period = range.from === range.to ? formatDate(range.from) : `${formatDate(range.from)} لحد ${formatDate(range.to)}`;

  return (
    <>
      <PageHeader title="التقارير" meta={period}>
        <Link className="btn btn-quiet" href="/reports/weekly">
          <CalendarDays size={18} aria-hidden />
          أرقام الأسبوع
        </Link>
        {report && (
          // A plain link: the file is downloaded, not shown.
          <a className="btn btn-primary" href={`/reports/export?from=${range.from}&to=${range.to}`} download>
            <Download size={18} aria-hidden />
            تصدير إكسل
          </a>
        )}
      </PageHeader>
      <RangePicker base="/reports" current={range} today={today} />
      <LoadError show={!!error} />
      <ReportView report={report} range={range} />
    </>
  );
}
