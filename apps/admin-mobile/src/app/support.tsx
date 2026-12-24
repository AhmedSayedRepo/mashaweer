import { router } from 'expo-router';
import { loadTickets } from '../lib/data';
import { useLive } from '../lib/live';
import { useNetwork } from '../lib/network';
import { useNow } from '../lib/useNow';
import { SupportScreen } from '../screens/SupportScreen';
import { Spinner } from '../ui/kit';

export default function Support() {
  const { net, reload: reloadNetwork } = useNetwork();
  const { data, error, reload, refresh, refreshing } = useLive(loadTickets, { tables: ['support_tickets'], channel: 'admin-support', pollMs: 15000 });
  const now = useNow();
  if (!net) return <Spinner />;
  return (
    <SupportScreen
      net={net}
      tickets={data}
      now={now}
      error={error}
      refreshing={refreshing}
      onRefresh={refresh}
      onChanged={() => {
        reload();
        reloadNetwork();
      }}
      onOpenShop={(id) => router.push({ pathname: '/shop/[id]', params: { id } })}
      onOpenCourier={(id) => router.push({ pathname: '/courier/[id]', params: { id } })}
    />
  );
}
