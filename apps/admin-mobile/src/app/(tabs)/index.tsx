import { router } from 'expo-router';
import { useNetwork } from '../../lib/network';
import { useNow } from '../../lib/useNow';
import { TodayScreen } from '../../screens/TodayScreen';
import { Spinner } from '../../ui/kit';

export default function Today() {
  const { net, error, refresh, refreshing, reload } = useNetwork();
  const now = useNow();
  if (!net) return <Spinner />;
  return (
    <TodayScreen
      net={net}
      now={now}
      error={error}
      refreshing={refreshing}
      onRefresh={refresh}
      onChanged={reload}
      open={{
        shop: (id) => router.push({ pathname: '/shop/[id]', params: { id } }),
        courier: (id) => router.push({ pathname: '/courier/[id]', params: { id } }),
        order: (id) => router.push({ pathname: '/order/[id]', params: { id } }),
        accounts: (kind, status) => router.navigate({ pathname: '/accounts', params: { kind, status: status ?? '', at: String(Date.now()) } }),
        orders: (filter, deliveredOn) =>
          router.navigate({ pathname: '/orders', params: { filter, on: deliveredOn ?? '', from: '', to: '', at: String(Date.now()) } }),
        dayPasses: () => router.push({ pathname: '/payments', params: { range: 'today', kind: 'day_pass' } }),
        tab: (name) => router.navigate(`/${name}`),
        transfers: () => router.push('/transfers'),
      }}
    />
  );
}
