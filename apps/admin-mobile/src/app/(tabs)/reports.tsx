import { cairoToday, reportRanges } from '@mashaweer/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { loadReport } from '../../lib/data';
import { useLive } from '../../lib/live';
import { ReportsScreen } from '../../screens/ReportsScreen';

export default function Reports() {
  const today = cairoToday();
  const [r, setRange] = useState(() => reportRanges(today)[1]!);
  const { data, error, refresh, refreshing } = useLive(() => loadReport(r.from, r.to), {
    tables: [],
    channel: 'admin-report',
    pollMs: 60000,
    key: `${r.from}:${r.to}`,
  });
  return (
    <ReportsScreen
      today={today}
      open={{
        weekly: () => router.push('/weekly'),
        orders: (filter, from, to) => router.navigate({ pathname: '/orders', params: { filter, from, to, on: '', at: String(Date.now()) } }),
        payments: (from, to, kind) => router.push({ pathname: '/payments', params: { from, to, kind } }),
        shop: (id) => router.push({ pathname: '/shop/[id]', params: { id } }),
        courier: (id) => router.push({ pathname: '/courier/[id]', params: { id } }),
      }}
      range={r}
      onRange={setRange}
      report={data}
      error={error}
      refreshing={refreshing}
      onRefresh={refresh}
    />
  );
}
