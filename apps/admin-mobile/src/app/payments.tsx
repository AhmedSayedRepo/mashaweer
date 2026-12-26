import { cairoToday, isDay, reportRanges, tr } from '@mashaweer/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { loadPayments } from '../lib/data';
import { useLive } from '../lib/live';
import { PaymentsScreen } from '../screens/PaymentsScreen';

export default function Payments() {
  const today = cairoToday();
  // From a tapped figure: a quick range or the days it counted, and the kind it counted.
  const params = useLocalSearchParams<{ range?: string; from?: string; to?: string; kind?: string }>();
  const [range, setRange] = useState(() => {
    const { from, to } = params;
    if (isDay(from) && isDay(to) && from <= to) return { key: 'custom', label: tr('فترة مخصوصة'), from, to };
    return reportRanges(today).find((r) => r.key === params.range) ?? reportRanges(today)[1]!;
  });
  const { data, error, refresh, refreshing } = useLive(async () => ({ from: range.from, to: range.to, rows: await loadPayments(range.from, range.to) }), {
    tables: ['subscriptions', 'courier_day_passes'],
    channel: 'admin-payments',
    key: `${range.from}:${range.to}`,
  });
  return (
    <PaymentsScreen
      today={today}
      initialKind={params.kind === 'subscription' || params.kind === 'day_pass' ? params.kind : 'all'}
      range={range}
      onRange={setRange}
      // Not the last period's rows under the new period's name.
      rows={data && data.from === range.from && data.to === range.to ? data.rows : null}
      error={error}
      refreshing={refreshing}
      onRefresh={refresh}
      onOpenShop={(id) => router.push({ pathname: '/shop/[id]', params: { id } })}
      onOpenCourier={(id) => router.push({ pathname: '/courier/[id]', params: { id } })}
    />
  );
}
