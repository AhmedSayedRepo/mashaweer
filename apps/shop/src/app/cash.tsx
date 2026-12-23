import { askSheet, callPhone, getSupabase } from '@mashaweer/mobile';
import { errorMessageAr, formatEgp, isTransfer, ordersCountAr } from '@mashaweer/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { type ShopCashRow, useShopCash } from '../lib/cash';
import { ShopCash } from '../screens/ShopCash';

export default function Cash() {
  const { items, error: failed, reload } = useShopCash();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');

  async function receive(key: string, rows: ShopCashRow[]) {
    const amount = formatEgp(rows.reduce((n, r) => n + Number(r.amount_egp), 0));
    const courier = rows[0]!.courier_name || 'الطيار';
    const transfer = isTransfer(rows[0]!.transfer_state);
    const sure = await askSheet({
      icon: 'cash-check',
      title: transfer ? `${amount} وصلت حسابك؟` : `استلمت ${amount} من ${courier}؟`,
      lines: [transfer ? 'اتأكد من رسالة البنك أو المحفظة، مش من صورة التحويل بس.' : `فلوس ${ordersCountAr(rows.length)}. عدّها قبل ما تأكد، لأن التأكيد مابيرجعش.`],
      ok: transfer ? 'أيوه، وصلت' : 'أيوه، استلمتها',
      later: 'لسه',
    });
    if (!sure) return false;
    setBusy(key);
    setError('');
    const { error: err } = await getSupabase().rpc('shop_receive_cash', { p_orders: rows.map((r) => r.order_id) });
    if (err) setError(errorMessageAr(err));
    await reload();
    setBusy(null);
    return !err;
  }

  async function refuse(row: ShopCashRow) {
    const sure = await askSheet({
      icon: 'cash-remove',
      title: 'التحويل ما وصلش حسابك؟',
      lines: [`المبلغ هيرجع يتحسب على ${row.courier_name || 'الطيار'}، وهيوصله إشعار.`],
      ok: 'أيوه، ما وصلش',
      later: 'هراجع تاني',
    });
    if (!sure) return;
    setBusy(row.order_id);
    setError('');
    const { error: err } = await getSupabase().rpc('shop_refuse_transfer', { p_order: row.order_id });
    if (err) setError(errorMessageAr(err));
    await reload();
    setBusy(null);
  }

  return (
    <ShopCash rows={items} failed={failed} error={error} busy={busy} onReceive={receive} onRefuse={refuse} onCall={callPhone} onBack={() => router.back()} onRefresh={reload} />
  );
}
