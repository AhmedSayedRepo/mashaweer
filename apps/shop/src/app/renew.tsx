import { useAuth, useHoldUpdate } from '@mashaweer/mobile';
import { router } from 'expo-router';
import { useState } from 'react';
import { feeChecking, sendFee, useShopFee } from '../lib/fee';
import { PayFee } from '../screens/PayFee';
import { tr } from '@mashaweer/shared';

export default function Renew() {
  const { session } = useAuth();
  const { fee, loaded, failed, reload } = useShopFee(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // The one this screen waits for: sent here, or still being checked when it opened.
  const [waitedFor, setWaitedFor] = useState<string | null>(null);
  if (fee?.transfer_id && feeChecking(fee) && waitedFor !== fee.transfer_id) setWaitedFor(fee.transfer_id);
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
      busy={busy}
      error={error}
      renewed={fee?.state === 'confirmed' && fee.transfer_id === waitedFor}
      onPick={pick}
      onBack={() => router.back()}
      onRefresh={reload}
    />
  );
}
