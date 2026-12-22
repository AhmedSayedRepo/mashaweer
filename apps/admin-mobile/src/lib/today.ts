import { cairoToday, isStaleOrder } from '@mashaweer/shared';
import type { Network } from './data';
import { subscriptionView } from './format';

export const OPEN_STATUSES = ['requested', 'accepted', 'picked_up'] as const;
export const isOpen = (status: string) => (OPEN_STATUSES as readonly string[]).includes(status);

/** Everything on the Today screen: headline numbers and what needs the admin now. */
export function todayView(net: Network, now: number) {
  const { shops, couriers, today, latestSub, paidToday, unregistered } = net;
  const stale = net.orders.filter((o) => isStaleOrder(o.status, o.requested_at, now));
  const openOrders = net.orders.filter((o) => isOpen(o.status));
  const pendingShops = shops.filter((s) => s.status === 'pending');
  const pendingCouriers = couriers.filter((c) => c.status === 'pending');
  const subsDue = shops
    .filter((s) => s.status === 'active')
    .map((s) => ({ shop: s, sub: subscriptionView(latestSub.get(s.id), today) }))
    .filter(({ sub }) => sub.tone !== 'ok');
  const approved = couriers.filter((c) => c.status === 'approved');
  const unpaid = approved.filter((c) => !paidToday.has(c.id));
  const deliveredToday = net.orders.filter(
    (o) => o.status === 'delivered' && !!o.delivered_at && cairoToday(new Date(o.delivered_at)) === today,
  ).length;

  return {
    stale,
    openOrders,
    pendingShops,
    pendingCouriers,
    subsDue,
    unpaid,
    unregistered,
    approved,
    activeShops: shops.filter((s) => s.status === 'active').length,
    available: approved.filter((c) => c.is_available).length,
    deliveredToday,
    attention:
      stale.length +
      pendingShops.length +
      pendingCouriers.length +
      subsDue.length +
      unpaid.length +
      unregistered.length,
  };
}
