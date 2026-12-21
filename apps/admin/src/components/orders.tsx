import { ORDER_STATUS_AR, formatEgp, isStaleOrder, minutesAgoAr } from '@mashaweer/shared';
import { XCircle } from 'lucide-react';
import type { Order } from '@/lib/data';
import { cancelOrder } from '@/app/actions';
import { AssignForm, type CourierOption } from '@/app/forms';
import { Badge, Phone } from './ui';

const TONE = { requested: 'warn', accepted: 'info', picked_up: 'info', delivered: 'ok', cancelled: 'none' } as const;

export function OrderStatus({ order, now }: { order: Order; now: number }) {
  if (isStaleOrder(order.status, order.requested_at, now)) return <Badge tone="bad">محدش قبله</Badge>;
  return <Badge tone={TONE[order.status]}>{ORDER_STATUS_AR[order.status]}</Badge>;
}

/** One order as a row in the attention list or the orders table. */
export function OrderItem({ order, now, assign }: { order: Order; now: number; assign?: CourierOption[] }) {
  const courier = order.couriers;
  return (
    <li className="item">
      <div className="item-main">
        <strong>{order.shops?.name ?? 'محل'}</strong>
        <OrderStatus order={order} now={now} />
        <span className="muted">{minutesAgoAr(order.requested_at, now)}</span>
      </div>
      <div className="item-meta">
        <span>{order.dropoff_address}</span>
        <span className="muted">{formatEgp(order.delivery_fee_egp)}</span>
        {courier && (
          <span>
            {courier.profiles?.full_name || 'طيار من غير اسم'} · <Phone value={courier.profiles?.phone} />
          </span>
        )}
      </div>
      {order.status === 'requested' && assign && (
        <div className="item-assign">
          <AssignForm orderId={order.id} options={assign} />
        </div>
      )}
      {(order.status === 'requested' || order.status === 'accepted') && (
        <form className="item-action">
          <button className="btn btn-quiet btn-sm" formAction={cancelOrder.bind(null, order.id)}>
            <XCircle aria-hidden="true" size={16} />
            إلغاء
          </button>
        </form>
      )}
    </li>
  );
}
