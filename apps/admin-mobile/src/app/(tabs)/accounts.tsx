import { router } from 'expo-router';
import { useNetwork } from '../../lib/network';
import { AccountsScreen } from '../../screens/AccountsScreen';
import { Spinner } from '../../ui/kit';

export default function Accounts() {
  const { net, error, refresh, refreshing } = useNetwork();
  if (!net) return <Spinner />;
  return (
    <AccountsScreen
      net={net}
      error={error}
      refreshing={refreshing}
      onRefresh={refresh}
      onOpenShop={(id) => router.push({ pathname: '/shop/[id]', params: { id } })}
      onOpenCourier={(id) => router.push({ pathname: '/courier/[id]', params: { id } })}
    />
  );
}
