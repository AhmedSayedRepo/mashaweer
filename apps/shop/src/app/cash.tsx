import { askSheet, callPhone, getSupabase } from '@mashaweer/mobile';
import { errorMessageAr, formatEgp, isTransfer, ordersCountAr, tr } from '@mashaweer/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { type LateCutRow, type ShopCashRow, useLateCuts, useShopCash } from '../lib/cash';
import { ShopCash } from '../screens/ShopCash';

export default function Cash() {
  const { items, error: failed, reload } = useShopCash();
  const { items: cuts, reload: reloadCuts } = useLateCuts();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');

  async function receive(key: string, rows: ShopCashRow[]) {
    const amount = formatEgp(rows.reduce((n, r) => n + Number(r.amount_egp), 0));
    const courier = rows[0]!.courier_name || tr('الطيار');
    const transfer = isTransfer(rows[0]!.transfer_state);
    const sure = await askSheet({
      icon: 'cash-check',
      title: transfer ? tr('{0} وصلت حسابك؟', amount) : tr('استلمت {0} من {1}؟', amount, courier),
      lines: [transfer ? tr('اتأكد من رسالة البنك أو المحفظة، مش من صورة التحويل بس.') : tr('فلوس {0}. عدّها قبل ما تأكد، لأن التأكيد مابيرجعش.', ordersCountAr(rows.length))],
      ok: transfer ? tr('أيوه، وصلت') : tr('أيوه، استلمتها'),
      later: tr('لسه'),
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

  async function receiveCut(key: string, rows: LateCutRow[]) {
    const amount = formatEgp(rows.reduce((n, r) => n + Number(r.amount_egp), 0));
    const sure = await askSheet({
      icon: 'cash-check',
      title: tr('استلمت {0} من {1}؟', amount, rows[0]!.courier_name || tr('الطيار')),
      lines: [tr('ده خصم التأخير. التأكيد مابيرجعش.')],
      ok: tr('أيوه، استلمتها'),
      later: tr('لسه'),
    });
    if (!sure) return;
    setBusy(key);
    setError('');
    const { error: err } = await getSupabase().rpc('shop_receive_late_cuts', { p_orders: rows.map((r) => r.order_id) });
    if (err) setError(errorMessageAr(err));
    await reloadCuts();
    setBusy(null);
  }

  async function refuse(row: ShopCashRow) {
    const sure = await askSheet({
      icon: 'cash-remove',
      title: tr('التحويل ما وصلش حسابك؟'),
      lines: [tr('المبلغ هيرجع يتحسب على {0}، وهيوصله إشعار.', row.courier_name || tr('الطيار'))],
      ok: tr('أيوه، ما وصلش'),
      later: tr('هراجع تاني'),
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
    <ShopCash
      rows={items}
      cuts={cuts ?? []}
      failed={failed}
      error={error}
      busy={busy}
      onReceive={receive}
      onReceiveCut={receiveCut}
      onRefuse={refuse}
      onCall={callPhone}
      onBack={() => router.back()}
      onRefresh={() => Promise.all([reload(), reloadCuts()])}
    />
  );
}
