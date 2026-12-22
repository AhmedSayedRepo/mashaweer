import { cairoToday, reportRanges } from '@mashaweer/shared';
import { useState } from 'react';
import { loadReport } from '../../lib/data';
import { useLive } from '../../lib/live';
import { ReportsScreen } from '../../screens/ReportsScreen';

export default function Reports() {
  const today = cairoToday();
  const [range, setRange] = useState('7d');
  const r = reportRanges(today).find((x) => x.key === range)!;
  const { data, error, refresh, refreshing } = useLive(() => loadReport(r.from, r.to), {
    tables: [],
    channel: 'admin-report',
    pollMs: 120000,
    key: `${r.from}:${r.to}`,
  });
  return (
    <ReportsScreen
      today={today}
      range={range}
      onRange={setRange}
      report={data}
      error={error}
      refreshing={refreshing}
      onRefresh={refresh}
    />
  );
}
