import { freeUntil, cairoToday, isLostCourier, isSilentCourier, isStaleOrder } from '@mashaweer/shared';
import type { Network, Order } from './data';
import { subscriptionView } from './format';

export const OPEN_STATUSES = ['requested', 'accepted', 'picked_up'] as const;
export const isOpen = (status: string) => (OPEN_STATUSES as readonly string[]).includes(status);

/** An order whose courier's phone went silent (see isLostCourier). */
export const hasLostCourier = (o: Order, now: number) =>
  isLostCourier(o, o.couriers?.courier_locations?.updated_at, now);

/** Everything on the Today screen: headline numbers and what needs the admin now. */
export function todayView(net: Network, now: number) {
  const { shops, couriers, today, latestSub, paidToday, unregistered } = net;
  const stale = net.orders.filter((o) => isStaleOrder(o.status, o.requested_at, now));
  const lost = net.orders.filter((o) => hasLostCourier(o, now));
  // No courier can take it, and it is too new to be in `stale`.
  const unserved = net.orders.filter((o) => o.unserved && !isStaleOrder(o.status, o.requested_at, now));
  // On shift and the position stopped arriving. Those with an order are already in `lost`.
  const silent = couriers.filter(
    (c) => isSilentCourier(c, c.courier_locations?.updated_at, now) && !lost.some((o) => o.courier_id === c.id),
  );
  const openOrders = net.orders.filter((o) => isOpen(o.status));
  const pendingShops = shops.filter((s) => s.status === 'pending');
  const pendingCouriers = couriers.filter((c) => c.status === 'pending');
  const subsDue = shops
    .filter((s) => s.status === 'active')
    .map((s) => ({ shop: s, sub: subscriptionView(latestSub.get(s.id), today) }))
    .filter(({ sub }) => sub.tone !== 'ok');
  const approved = couriers.filter((c) => c.status === 'approved');
  // In their first two weeks: nothing to pay, so neither paid nor owing.
  const free = approved.filter((c) => !paidToday.has(c.id) && freeUntil(c.free_until, today, net.campaign)).length;
  const unpaid = approved.filter((c) => !paidToday.has(c.id) && !freeUntil(c.free_until, today, net.campaign));
  const deliveredToday = net.orders.filter(
    (o) => o.status === 'delivered' && !!o.delivered_at && cairoToday(new Date(o.delivered_at)) === today,
  ).length;

  return {
    stale,
    unserved,
    lost,
    silent,
    openOrders,
    pendingShops,
    pendingCouriers,
    subsDue,
    unpaid,
    free,
    unregistered,
    approved,
    activeShops: shops.filter((s) => s.status === 'active').length,
    available: approved.filter((c) => c.is_available).length,
    deliveredToday,
    attention:
      stale.length +
      unserved.length +
      lost.length +
      silent.length +
      pendingShops.length +
      pendingCouriers.length +
      subsDue.length +
      unpaid.length +
      unregistered.length +
      net.signups.length +
      net.logins.length,
  };
}
