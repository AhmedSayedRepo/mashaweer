import { signOut } from '@mashaweer/mobile';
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
      onSignOut={signOut}
      open={{
        shop: (id) => router.push({ pathname: '/shop/[id]', params: { id } }),
        courier: (id) => router.push({ pathname: '/courier/[id]', params: { id } }),
        order: (id) => router.push({ pathname: '/order/[id]', params: { id } }),
        accounts: (kind) => router.navigate({ pathname: '/accounts', params: { kind, at: String(Date.now()) } }),
        tab: (name) => router.navigate(`/${name}`),
      }}
    />
  );
}
