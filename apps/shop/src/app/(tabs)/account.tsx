import { getSupabase, signOut } from '@mashaweer/mobile';
import { errorMessageAr } from '@mashaweer/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { useShop } from '../../lib/shop';
import { useTransfersOn } from '../../lib/transfers';
import { ShopAccount } from '../../screens/ShopAccount';

export default function Account() {
  const { shop, subscription, owner, profile, refresh } = useShop();
  const [error, setError] = useState('');
  const transfers = useTransfersOn();
  if (!shop) return null;

  async function leave() {
    setError('');
    const supabase = getSupabase();
    const { data, error: readError } = await supabase.from('shop_staff').select('id').eq('user_id', profile.profile?.id ?? '').maybeSingle();
    const { error: err } = data ? await supabase.rpc('remove_shop_staff', { p_staff: data.id }) : { error: readError };
    if (err) setError(errorMessageAr(err));
    refresh();
  }

  return (
    <ShopAccount
      shop={shop}
      subscription={subscription}
      onSubscription={owner ? () => router.push('/subscription') : undefined}
      onTeam={owner ? () => router.push('/team') : undefined}
      onPayments={owner ? () => router.push('/payments') : undefined}
      onRelay={owner ? () => router.push('/relay') : undefined}
      onTransfers={transfers ? () => router.push('/transfers') : undefined}
      onLeave={owner ? undefined : leave}
      error={error}
      onSupport={() => router.push('/support')}
      onSignOut={signOut}
    />
  );
}
