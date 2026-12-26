import { askSheet, getSupabase } from '@mashaweer/mobile';
import { errorMessageAr, formatEgp, tr } from '@mashaweer/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { type ShopTransfer, useShopTransfers } from '../lib/transfers';
import { ShopTransfers } from '../screens/ShopTransfers';

export default function Transfers() {
  const { items, error: failed, reload } = useShopTransfers();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');

  async function decide(row: ShopTransfer, run: () => PromiseLike<{ error: { message: string } | null }>) {
    setBusy(row.order_id);
    setError('');
    const { error: err } = await run();
    if (err) setError(errorMessageAr(err));
    await reload();
    setBusy(null);
  }

  async function receive(row: ShopTransfer) {
    const sure = await askSheet({ icon: 'cash-check', title: tr('{0} وصلت حسابك؟', formatEgp(Number(row.amount_egp))), lines: [tr('اتأكد من رسالة البنك أو المحفظة، مش من صورة التحويل بس.')], ok: tr('أيوه، وصلت'), later: tr('لسه') });
    if (sure) await decide(row, () => getSupabase().rpc('shop_receive_cash', { p_orders: [row.order_id] }));
  }

  async function refuse(row: ShopTransfer) {
    const sure = await askSheet({ icon: 'cash-remove', title: tr('التحويل ما وصلش حسابك؟'), lines: [tr('المبلغ هيرجع يتحسب على {0}، وهيوصله إشعار.', row.courier_name || tr('الطيار'))], ok: tr('أيوه، ما وصلش'), later: tr('هراجع تاني') });
    if (sure) await decide(row, () => getSupabase().rpc('shop_refuse_transfer', { p_order: row.order_id }));
  }

  return <ShopTransfers rows={items} failed={failed} error={error} busy={busy} onReceive={receive} onRefuse={refuse} onBack={() => router.back()} onRefresh={reload} />;
}
