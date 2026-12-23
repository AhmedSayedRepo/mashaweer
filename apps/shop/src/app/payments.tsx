import { Loading, getSupabase } from '@mashaweer/mobile';
import { type PayMethod, errorMessageAr } from '@mashaweer/shared';
import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { PaymentMethods } from '../screens/PaymentMethods';
import { useMyShop } from '../useMyShop';

export default function Payments() {
  const { shop, owner, loading, refresh } = useMyShop();
  // What was just saved, until the shop is read again.
  const [chosen, setChosen] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (loading) return <Loading />;
  if (!shop || !owner) return <Redirect href="/" />;

  async function choose(accepts: PayMethod[]) {
    setBusy(true);
    setError('');
    const { data, error: err } = await getSupabase().rpc('set_shop_accepts', { p_accepts: accepts });
    setBusy(false);
    if (err) return setError(errorMessageAr(err));
    setChosen(data);
    refresh();
  }

  return <PaymentMethods accepts={chosen ?? shop.accepts} busy={busy} saved={chosen !== null && !error} error={error} onChoose={choose} onBack={() => router.back()} />;
}
