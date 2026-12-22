import { signOut } from '@mashaweer/mobile';
import { router } from 'expo-router';
import { useShop } from '../../lib/shop';
import { ShopAccount } from '../../screens/ShopAccount';

export default function Account() {
  const { shop, subscription } = useShop();
  if (!shop) return null;
  return <ShopAccount shop={shop} subscription={subscription} onSubscription={() => router.push('/subscription')} onSupport={() => router.push('/support')} onSignOut={signOut} />;
}
