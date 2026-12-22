import { router } from 'expo-router';
import { useNetwork } from '../../lib/network';
import { useNow } from '../../lib/useNow';
import { OrdersScreen } from '../../screens/OrdersScreen';
import { Spinner } from '../../ui/kit';

export default function Orders() {
  const { net, error, refresh, refreshing } = useNetwork();
  const now = useNow();
  if (!net) return <Spinner />;
  return (
    <OrdersScreen
      net={net}
      now={now}
      error={error}
      refreshing={refreshing}
      onRefresh={refresh}
      onOpen={(id) => router.push({ pathname: '/order/[id]', params: { id } })}
    />
  );
}
