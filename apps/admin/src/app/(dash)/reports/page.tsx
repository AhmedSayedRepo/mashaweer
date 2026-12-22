import { cairoToday } from '@mashaweer/shared';
import { ReportView } from '@/components/report-view';
import { LoadError, PageHeader } from '@/components/ui';
import { RangePicker, resolveRange, type RangeParams } from '@/components/range-picker';
import { loadReport } from '@/lib/data';
import { formatDate } from '@/lib/format';

export default async function ReportsPage({ searchParams }: { searchParams: Promise<RangeParams> }) {
  const today = cairoToday();
  const range = resolveRange(await searchParams, today);
  const { report, error } = await loadReport(range.from, range.to);
  const period = range.from === range.to ? formatDate(range.from) : `${formatDate(range.from)} لحد ${formatDate(range.to)}`;

  return (
    <>
      <PageHeader title="التقارير" meta={period} />
      <RangePicker base="/reports" current={range} today={today} />
      <LoadError show={!!error} />
      <ReportView report={report} range={range} />
    </>
  );
}
