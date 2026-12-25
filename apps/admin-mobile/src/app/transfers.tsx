import { router, useLocalSearchParams } from 'expo-router';
import { loadTransfers } from '../lib/fees';
import { useLive } from '../lib/live';
import { useNetwork } from '../lib/network';
import { TransfersScreen } from '../screens/TransfersScreen';

export default function Transfers() {
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  const { reload: reloadNetwork } = useNetwork();
  const { data, error, reload, refresh, refreshing } = useLive(loadTransfers, { tables: ['fee_transfers', 'orders'], channel: 'admin-transfers', pollMs: 15000 });
  return (
    <TransfersScreen
      data={data}
      error={error}
      refreshing={refreshing}
      onRefresh={refresh}
      initialTab={tab === 'shops' ? 'shops' : 'couriers'}
      onBack={() => router.back()}
      onChanged={() => {
        reload();
        reloadNetwork();
      }}
    />
  );
}
