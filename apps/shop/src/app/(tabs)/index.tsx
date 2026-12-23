import { Body, PushHelp, StatusNote, callPhone, getSupabase, space } from '@mashaweer/mobile';
import { cairoToday, errorMessageAr, groupOrdersByDay, isActiveOrder, trackMessageAr, whatsAppLink } from '@mashaweer/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { Linking, View } from 'react-native';
import { splitCash, useShopCash } from '../../lib/cash';
import { useShopOrders } from '../../lib/orders';
import { PUSH_WHY } from '../../lib/push';
import { useShop } from '../../lib/shop';
import { ShopHome } from '../../screens/ShopHome';
import { ShopOrderCard } from '../../screens/ShopOrderCard';

export default function Home() {
  const { shop, subscription, owner, refresh } = useShop();
  const active = shop?.status === 'active';
  const { items: orders, reload } = useShopOrders(!!active);
  const { items: cashRows, reload: reloadCash } = useShopCash(!!active);
  const [busy, setBusy] = useState<string | null>(null);
  const [sharing, setSharing] = useState<string | null>(null);
  const [error, setError] = useState('');
  if (!shop) return null;

  async function cancel(id: string) {
    setBusy(id);
    setError('');
    const { error: err } = await getSupabase().rpc('cancel_order', { p_order: id });
    setBusy(null);
    if (err) setError(errorMessageAr(err));
    reload();
  }

  async function share(id: string) {
    setSharing(id);
    setError('');
    const { data, error: err } = await getSupabase().rpc('shop_order_share', { p_order: id });
    setSharing(null);
    const row = data?.[0];
    if (err || !row?.customer_phone) return setError(err ? errorMessageAr(err) : 'مفيش رقم للعميل في الأوردر ده.');
    const code = orders?.find((o) => o.id === id)?.delivery_code;
    Linking.openURL(whatsAppLink(row.customer_phone, trackMessageAr({ ...row, delivery_code: code }))).catch(() => setError('واتساب مش متسطّب على الموبايل ده.'));
  }

  const current = orders?.filter((o) => isActiveOrder(o.status)) ?? null;
  const today = orders ? groupOrdersByDay(orders).find((d) => d.day === cairoToday()) : undefined;
  const numbers = orders ? { active: current?.length ?? 0, delivered: today?.delivered ?? 0, fees: today?.fees ?? 0 } : undefined;

  const total = (rows: { amount_egp: number }[]) => rows.reduce((n, r) => n + (Number(r.amount_egp) || 0), 0);
  const out = splitCash(cashRows ?? []);
  const cash = cashRows?.length ? { withCouriers: total(out.withCouriers), transfers: total(out.transfers) } : undefined;

  const list = (
    <View style={{ gap: space[3] }}>
      {error ? <StatusNote tone="danger" title={error} /> : null}
      <PushHelp why={PUSH_WHY} canHide />
      {current === null ? <Body muted>بنحمّل…</Body> : null}
      {current?.length === 0 ? <Body muted>مفيش أوردرات في الطريق دلوقتي. أول ما تطلب طيار هتتابعه من هنا.</Body> : null}
      {current?.map((o) => (
        <ShopOrderCard
          key={o.id}
          order={o}
          busy={busy === o.id}
          onCancel={() => cancel(o.id)}
          onCallCourier={() => o.courier_phone && callPhone(o.courier_phone)}
          onTrack={() => router.push({ pathname: '/track/[id]', params: { id: o.id } })}
          onShare={() => share(o.id)}
          sharing={sharing === o.id}
        />
      ))}
    </View>
  );

  return (
    <ShopHome
      shop={shop}
      subscription={subscription}
      numbers={numbers}
      cash={cash}
      onCash={() => router.push('/cash')}
      onRefresh={() => {
        refresh();
        reloadCash();
        return reload();
      }}
      onRequest={() => router.push('/request')}
      onSubscription={owner ? () => router.push('/subscription') : undefined}
      onAllOrders={() => router.navigate('/orders')}
      orders={active ? list : null}
    />
  );
}
