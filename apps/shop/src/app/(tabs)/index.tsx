import { Body, Grid, PushHelp, SlaSummary, StatusNote, callPhone, getSupabase, space, useCustomerMessages } from '@mashaweer/mobile';
import { byDeadline, cairoToday, deliveredSince, errorMessageAr, groupOrdersByDay, isActiveOrder, slaView, tr } from '@mashaweer/shared';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { splitCash, useLateCuts, useShopCash } from '../../lib/cash';
import { feeByTransfer, feeChecking, useShopFee } from '../../lib/fee';
import { type ShopOrder, useShopOrders } from '../../lib/orders';
import { PUSH_WHY } from '../../lib/push';
import { shareWithCustomer } from '../../lib/share';
import { useShop } from '../../lib/shop';
import { DeliveredCard } from '../../screens/DeliveredCard';
import { ShopHome } from '../../screens/ShopHome';
import { ShopOrderCard } from '../../screens/ShopOrderCard';

export default function Home() {
  const { shop, subscription, owner, refresh } = useShop();
  const active = shop?.status === 'active';
  const { items: orders, reload } = useShopOrders(!!active);
  const { items: cashRows, reload: reloadCash } = useShopCash(!!active);
  const { items: cutRows } = useLateCuts(!!active);
  const { fee, reload: reloadFee } = useShopFee(!!active && owner);
  // A renewal confirmed by Relay or the admin: the new end date, as soon as we hear.
  useEffect(() => {
    if (fee?.ends_on) refresh();
  }, [fee?.ends_on, refresh]);
  const [busy, setBusy] = useState<string | null>(null);
  const [sharing, setSharing] = useState<string | null>(null);
  const messages = useCustomerMessages();
  const [error, setError] = useState('');
  // Delivered while the shop was watching: each stays a moment before it leaves the list.
  const [last, setLast] = useState<ShopOrder[] | null>(null);
  const [delivered, setDelivered] = useState<ShopOrder[]>([]);
  if (orders !== last) {
    setLast(orders);
    const fresh = deliveredSince(last ?? [], orders ?? []);
    if (fresh.length) setDelivered((d) => [...d.filter((o) => !fresh.some((f) => f.id === o.id)), ...fresh]);
  }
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
    const problem = await shareWithCustomer(id);
    setSharing(null);
    if (problem) setError(problem);
  }

  // What is on the way, against the shop's delivery time: the most urgent first.
  const sla = (o: { requested_at: string }) => slaView(o.requested_at, shop.sla);
  const current = orders ? byDeadline(orders.filter((o) => isActiveOrder(o.status)), sla) : null;
  const today = orders ? groupOrdersByDay(orders).find((d) => d.day === cairoToday()) : undefined;
  const numbers = orders ? { active: current?.length ?? 0, delivered: today?.delivered ?? 0, fees: today?.fees ?? 0 } : undefined;

  const total = (rows: { amount_egp: number }[]) => rows.reduce((n, r) => n + (Number(r.amount_egp) || 0), 0);
  const out = splitCash(cashRows ?? []);
  // What a courier owes a restaurant for a late order is money with that courier too.
  const owedCuts = (cutRows ?? []).filter((c) => !c.received_at);
  const cash = cashRows?.length || owedCuts.length ? { withCouriers: total(out.withCouriers) + total(owedCuts), transfers: total(out.transfers) } : undefined;

  const list = (
    <View style={{ gap: space[3] }}>
      {error ? <StatusNote tone="danger" title={error} /> : null}
      <PushHelp why={PUSH_WHY} canHide />
      {current === null ? <Body muted>{tr('بنحمّل…')}</Body> : null}
      {delivered.map((o) => (
        <DeliveredCard key={o.id} id={o.id} address={o.dropoff_address} onGone={(id) => setDelivered((d) => d.filter((x) => x.id !== id))} />
      ))}
      {current?.length === 0 && !delivered.length ? <Body muted>{tr('مفيش أوردرات شغالة دلوقتي. أول ما تطلب طيار هتتابعه من هنا.')}</Body> : null}
      {current?.length ? <SlaSummary views={current.map(sla)} /> : null}
      <Grid min={340}>
      {current?.map((o) => (
        <ShopOrderCard
          key={o.id}
          order={o}
          sla={sla(o)}
          busy={busy === o.id}
          onCancel={() => cancel(o.id)}
          onCallCourier={() => o.courier_phone && callPhone(o.courier_phone)}
          onTrack={() => router.push({ pathname: '/track/[id]', params: { id: o.id } })}
          onShare={messages ? () => share(o.id) : undefined}
          sharing={sharing === o.id}
        />
      ))}
      </Grid>
    </View>
  );

  return (
    <ShopHome
      shop={shop}
      subscription={subscription}
      numbers={numbers}
      cash={cash}
      onCash={() => router.push('/cash')}
      renew={feeByTransfer(fee) ? { amount: Number(fee!.fee_egp), checking: feeChecking(fee) } : undefined}
      onRenew={() => router.push('/renew')}
      onRefresh={() => {
        refresh();
        reloadCash();
        reloadFee();
        return reload();
      }}
      onRequest={() => router.push('/request')}
      onSubscription={owner ? () => router.push('/subscription') : undefined}
      onAllOrders={() => router.navigate({ pathname: '/orders', params: { day: '', phone: '', at: String(Date.now()) } })}
      onToday={() => router.navigate({ pathname: '/orders', params: { day: cairoToday(), phone: '', at: String(Date.now()) } })}
      orders={active ? list : null}
    />
  );
}
