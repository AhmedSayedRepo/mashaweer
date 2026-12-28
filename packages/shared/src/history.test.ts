import { describe, expect, it } from 'vitest';
import { deliveryMinutes, groupOrdersByDay, isActiveOrder, relativeDayAr, stepMinutes, deliveredSince } from './history';

const o = (status: string, at: string, fee = 25, value = 0) => ({
  status,
  requested_at: at,
  delivered_at: status === 'delivered' ? at : null,
  cancelled_at: status === 'cancelled' ? at : null,
  delivery_fee_egp: fee,
  order_value_egp: value,
});

describe('groupOrdersByDay', () => {
  it('groups finished orders by Cairo day, newest first, and totals delivered ones', () => {
    const days = groupOrdersByDay([
      o('delivered', '2026-12-21T10:00:00Z', 30, 200),
      o('cancelled', '2026-12-21T11:00:00Z', 25),
      o('delivered', '2026-12-20T09:00:00Z', 20),
      o('accepted', '2026-12-21T12:00:00Z'),
    ]);
    expect(days.map((d) => d.day)).toEqual(['2026-12-21', '2026-12-20']);
    expect(days[0]!).toMatchObject({ delivered: 1, cancelled: 1, fees: 30, collected: 200 });
    expect(days[0]!.orders).toHaveLength(2);
  });

  it('uses the Cairo date, not UTC (23:30 UTC is the next day in Cairo)', () => {
    expect(groupOrdersByDay([o('delivered', '2026-12-20T23:30:00Z')])[0]!.day).toBe('2026-12-21');
  });

  it('reads numeric strings from the database', () => {
    const [d] = groupOrdersByDay([{ ...o('delivered', '2026-12-21T10:00:00Z'), delivery_fee_egp: '35' as unknown as number }]);
    expect(d!.fees).toBe(35);
  });
});

describe('relativeDayAr', () => {
  it('names today and yesterday only', () => {
    expect(relativeDayAr('2026-12-21', '2026-12-21')).toBe('النهارده');
    expect(relativeDayAr('2026-12-20', '2026-12-21')).toBe('امبارح');
    expect(relativeDayAr('2026-12-18', '2026-12-21')).toBeNull();
  });
});

it('isActiveOrder', () => {
  expect(isActiveOrder('picked_up')).toBe(true);
  expect(isActiveOrder('delivered')).toBe(false);
});

describe('delivery time', () => {
  const at = (time: string) => `2026-12-21T${time}Z`;

  it('counts from the request to the delivery, and only for delivered orders', () => {
    const order = { status: 'delivered', requested_at: at('16:55:00'), delivered_at: at('17:29:10') };
    expect(deliveryMinutes(order)).toBe(34);
    expect(deliveryMinutes({ ...order, delivered_at: at('16:55:10') })).toBe(1);
    expect(deliveryMinutes({ ...order, status: 'picked_up', delivered_at: null })).toBeNull();
    expect(deliveryMinutes({ ...order, status: 'cancelled' })).toBeNull();
  });

  it('splits it into steps that add up to the whole', () => {
    expect(stepMinutes([at('16:55:00'), at('16:58:20'), at('17:11:40'), at('17:29:10')])).toEqual([null, 3, 14, 17]);
    // A step that never happened is passed over.
    expect(stepMinutes([at('16:55:00'), null, at('17:11:00')])).toEqual([null, null, 16]);
  });
});

it('knows which orders were delivered since the last look', () => {
  const before = [
    { id: 'a', status: 'picked_up' },
    { id: 'b', status: 'requested' },
    { id: 'c', status: 'delivered' },
  ];
  const now = [
    { id: 'a', status: 'delivered' },
    { id: 'b', status: 'accepted' },
    { id: 'c', status: 'delivered' },
    { id: 'd', status: 'delivered' },
  ];
  expect(deliveredSince(before, now).map((o) => o.id)).toEqual(['a']);
  // The first look shows nothing as just delivered.
  expect(deliveredSince([], now)).toEqual([]);
});
