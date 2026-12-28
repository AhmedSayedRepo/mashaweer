import { ORDER_STATUS_AR, deliveryMinutes, durationAr, formatEgp, isLostCourier, isStaleOrder, minutesAgoAr, type Sla } from '@mashaweer/shared';
import { Clock, ReceiptText, XCircle } from 'lucide-react';
import type { Order } from '@/lib/data';
import { cancelOrder } from '@/app/actions';
import { AssignForm, CloseOrderForm, type CourierOption } from '@/app/forms';
import { InlineDisclosure } from './disclosure';
import { SlaLine, slaStyle } from './sla';
import { Badge, Phone } from './ui';

const TONE = { requested: 'warn', accepted: 'info', picked_up: 'info', delivered: 'ok', cancelled: 'none' } as const;

/** An order whose courier's phone went silent (see isLostCourier). */
export function hasLostCourier(order: Order, now: number) {
  return isLostCourier(order, order.couriers?.courier_locations?.updated_at, now);
}

export function OrderStatus({ order, now }: { order: Order; now: number }) {
  if (isStaleOrder(order.status, order.requested_at, now)) return <Badge tone="bad">محدش قبله</Badge>;
  if (hasLostCourier(order, now)) return <Badge tone="bad">الطيار مختفي</Badge>;
  return <Badge tone={TONE[order.status]}>{ORDER_STATUS_AR[order.status]}</Badge>;
}

/** One order as a row in the attention list or the orders table. */
export function OrderItem({ order, now, assign, sla, motion }: { order: Order; now: number; assign?: CourierOption[]; sla?: Sla; motion?: string }) {
  const courier = order.couriers;
  const seen = courier?.courier_locations?.updated_at;
  const took = deliveryMinutes(order);
  return (
    <li className={sla ? 'item item-sla' : 'item'} style={sla && slaStyle(sla)} data-motion={motion} data-done={motion ? '' : undefined}>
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
        {order.receipt_at && (
          <a className="receipt-link" href={`/orders/${order.id}/receipt`} target="_blank" rel="noreferrer">
            <ReceiptText aria-hidden="true" size={16} />
            صورة الريسيت
          </a>
        )}
        {took !== null && (
          <span className="took">
            <Clock aria-hidden="true" size={16} />
            التوصيل خد {durationAr(took)}
          </span>
        )}
        {hasLostCourier(order, now) && <span>{seen ? `آخر مكان وصل ${minutesAgoAr(seen, now)}` : 'مكانه ما وصلش خالص'}</span>}
      </div>
      {sla && <SlaLine sla={sla} />}
      {order.status === 'requested' && assign && (
        <div className="item-assign">
          <AssignForm orderId={order.id} options={assign} />
        </div>
      )}
      {(order.status === 'accepted' || order.status === 'picked_up') && assign && order.courier_id && (
        <InlineDisclosure label="اتصرف في الأوردر">
          <p className="muted">كلّم الطيار والمحل الأول. لو حوّلته، الطيار الجديد هيبدأ من عند المحل.</p>
          <AssignForm orderId={order.id} options={assign} from={order.courier_id} />
          <CloseOrderForm orderId={order.id} pickedUp={order.status === 'picked_up'} />
        </InlineDisclosure>
      )}
      {order.status === 'requested' && (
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
