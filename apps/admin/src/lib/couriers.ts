import type { CourierOption } from '@/app/forms';
import type { Network } from './data';

/** Approved couriers to hand an order to: on shift with today's pass first, then the rest. */
export function courierOptions(net: Network): CourierOption[] {
  const rank = (c: Network['couriers'][number]) => (c.is_available ? 0 : 2) + (net.paidToday.has(c.id) ? 0 : 1);
  return net.couriers
    .filter((c) => c.status === 'approved')
    .sort((a, b) => rank(a) - rank(b))
    .map((c) => ({
      id: c.id,
      label: c.profiles?.full_name || `طيار ${c.plate_number}`,
      hint: [c.is_available ? 'متاح' : 'مش متاح', net.paidToday.has(c.id) ? null : 'ما دفعش النهارده'].filter(Boolean).join('، '),
      offShift: !c.is_available,
    }));
}
