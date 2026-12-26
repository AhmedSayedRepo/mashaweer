import { inCairoDays, isDay, tr } from '@mashaweer/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { loadOrdersBetween } from '../../lib/data';
import { useLive } from '../../lib/live';
import { useNetwork } from '../../lib/network';
import { useNow } from '../../lib/useNow';
import { type Filter, OrdersScreen, periodTitle } from '../../screens/OrdersScreen';
import { Spinner } from '../../ui/kit';

/** What a tapped figure passes: the filter, and the days it counted. `on` is the day of delivery. */
type Params = { filter?: Filter; from?: string; to?: string; on?: string; at?: string };

export default function Orders() {
  const { net, error, refresh, refreshing } = useNetwork();
  const now = useNow();
  const { filter, from, to, on, at } = useLocalSearchParams<Params>();
  const days = isDay(from) && isDay(to) && from <= to ? { from, to } : null;
  const key = days ? `${days.from}:${days.to}` : '';
  const { data, error: periodError, reload } = useLive(async () => ({ key, ...(days ? await loadOrdersBetween(days.from, days.to) : { rows: [], cut: false }) }), {
    tables: days ? ['orders'] : [],
    channel: 'admin-orders-period',
    pollMs: 60000,
    key,
  });
  if (!net) return <Spinner />;
  const clear = () => router.setParams({ filter: '' as Filter, from: '', to: '', on: '', at: String(Date.now()) });
  const loaded = data?.key === key ? data : null;
  const period = days
    ? { title: periodTitle(tr('الأوردرات اللي اتطلبت'), days.from, days.to), orders: loaded?.rows ?? null, cut: loaded?.cut, error: periodError, onClear: clear }
    : isDay(on)
      ? { title: periodTitle(tr('الأوردرات اللي اتسلّمت يوم'), on, on), orders: net.orders.filter((o) => inCairoDays(o.delivered_at, on, on)), onClear: clear }
      : undefined;
  return (
    <OrdersScreen
      key={at}
      initial={filter || undefined}
      period={period}
      net={net}
      now={now}
      error={error}
      refreshing={refreshing}
      onRefresh={() => {
        refresh();
        reload();
      }}
      onOpen={(id) => router.push({ pathname: '/order/[id]', params: { id } })}
    />
  );
}
