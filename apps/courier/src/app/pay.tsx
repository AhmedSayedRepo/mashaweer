import { useAuth, useHoldUpdate } from '@mashaweer/mobile';
import { router } from 'expo-router';
import { useState } from 'react';
import { sendFee, useCourierFee } from '../lib/fee';
import { PayFee } from '../screens/PayFee';
import { useMyCourier } from '../useMyCourier';
import { tr } from '@mashaweer/shared';

export default function Pay() {
  const { session } = useAuth();
  const { courier, refresh } = useMyCourier();
  const { fee, loaded, failed, reload } = useCourierFee(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useHoldUpdate(busy);

  async function pick() {
    setBusy(true);
    setError('');
    const err = await sendFee(session!.user.id).catch(() => tr('الصور ما فتحتش. جرّب تاني.'));
    await reload();
    setBusy(false);
    if (err) setError(err);
  }

  return (
    <PayFee
      fee={fee}
      loaded={loaded}
      failed={failed}
      onShift={!!courier?.is_available}
      busy={busy}
      error={error}
      onPick={pick}
      onBack={() => router.back()}
      onRefresh={() => {
        refresh();
        return reload();
      }}
    />
  );
}
