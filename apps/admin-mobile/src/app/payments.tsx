import { cairoToday, reportRanges } from '@mashaweer/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { loadPayments } from '../lib/data';
import { useLive } from '../lib/live';
import { PaymentsScreen } from '../screens/PaymentsScreen';

export default function Payments() {
  const today = cairoToday();
  const [range, setRange] = useState(() => reportRanges(today)[1]!);
  const { data, error, refresh, refreshing } = useLive(async () => ({ from: range.from, to: range.to, rows: await loadPayments(range.from, range.to) }), {
    tables: ['subscriptions', 'courier_day_passes'],
    channel: 'admin-payments',
    key: `${range.from}:${range.to}`,
  });
  return (
    <PaymentsScreen
      today={today}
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
