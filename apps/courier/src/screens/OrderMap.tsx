import { MapKey, StreetMap, type MapKeyItem, type MapLine, type MapMark } from '@mashaweer/mobile';
import type { ReactNode } from 'react';
import type { BoardOrder } from '../lib/board';
import { useMyPosition } from '../lib/tracking';
import { color, tr } from '@mashaweer/shared';

/** The order in hand on a map: the shop, the customer and the courier. The buttons for the road open Google Maps. */
/** `still`: a picture of the map only, for the new order's alert. */
export function OrderMap({ order, height = 280, still, slim, startFull, fullAction }: { order: BoardOrder; height?: number; still?: boolean; /** Small, inside a card: what the marks mean is said on the full screen only. */ slim?: boolean; startFull?: boolean; fullAction?: ReactNode }) {
  const me = useMyPosition();
  // The customer's place is hidden (null) until the courier accepts, and an order without a pin is saved with the shop's own place.
  const { dropoff_lat: lat, dropoff_lng: lng } = order as { dropoff_lat: number | null; dropoff_lng: number | null };
  const customer =
    lat == null || lng == null || (Math.abs(lat - order.shop_lat) < 1e-6 && Math.abs(lng - order.shop_lng) < 1e-6) ? null : { lat, lng };
  const marks: MapMark[] = [{ id: 'shop', kind: 'shop', lat: order.shop_lat, lng: order.shop_lng }];
  const key: MapKeyItem[] = [['shop', tr('المحل')]];
  if (customer) {
    marks.push({ id: 'customer', kind: 'customer', ...customer });
    key.push(['customer', tr('العميل')]);
  }
  if (me) {
    marks.push({ id: 'rider', kind: 'rider', ...me });
    key.push(['rider', tr('إنت')]);
  }
  // On the way to the shop: a straight dashed line to it. It is the direction, not the road.
  const lines: MapLine[] =
    me && order.status === 'accepted' && !still ? [{ points: [me, { lat: order.shop_lat, lng: order.shop_lng }], color: color.sign, weight: 4, dashed: true, grow: true }] : [];
  return (
    <StreetMap
      testID="order-map"
      startFull={startFull}
      fullAction={fullAction}
      label={tr('خريطة الأوردر')}
      height={height}
      marks={marks}
      lines={lines}
      fitKey={marks.map((m) => m.id).join()}
      still={still}
      legend={still ? undefined : <MapKey items={key} />}
      legendOnFullOnly={slim}
    />
  );
}
