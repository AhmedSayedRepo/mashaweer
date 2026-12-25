import { router, useLocalSearchParams } from 'expo-router';
import { useNetwork } from '../../lib/network';
import { AccountsScreen } from '../../screens/AccountsScreen';
import { Spinner } from '../../ui/kit';

export default function Accounts() {
  const { net, error, refresh, refreshing } = useNetwork();
  // From the buttons on «النهارده»: `at` is new on every press, so the list opens on what was pressed.
  const { kind, status, at } = useLocalSearchParams<{ kind?: string; status?: string; at?: string }>();
  if (!net) return <Spinner />;
  return (
    <AccountsScreen
      key={at}
      initialKind={kind === 'couriers' ? 'couriers' : 'shops'}
      initialStatus={status === 'pending' || status === 'on' ? status : 'all'}
      net={net}
      error={error}
      refreshing={refreshing}
      onRefresh={refresh}
      onOpenShop={(id) => router.push({ pathname: '/shop/[id]', params: { id } })}
      onOpenCourier={(id) => router.push({ pathname: '/courier/[id]', params: { id } })}
    />
  );
}
