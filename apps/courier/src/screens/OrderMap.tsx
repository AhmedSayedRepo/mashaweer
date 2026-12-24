import { MapKey, StreetMap, type MapKeyItem, type MapMark } from '@mashaweer/mobile';
import type { ReactNode } from 'react';
import type { BoardOrder } from '../lib/board';
import { useMyPosition } from '../lib/tracking';

/** The order in hand on a map: the shop, the customer and the courier. The buttons for the road open Google Maps. */
export function OrderMap({ order, startFull, fullAction }: { order: BoardOrder; startFull?: boolean; fullAction?: ReactNode }) {
  const me = useMyPosition();
  // An order whose customer has no pin is saved with the shop's own place.
  const noPin = Math.abs(order.dropoff_lat - order.shop_lat) < 1e-6 && Math.abs(order.dropoff_lng - order.shop_lng) < 1e-6;
  const marks: MapMark[] = [{ id: 'shop', kind: 'shop', lat: order.shop_lat, lng: order.shop_lng }];
  const key: MapKeyItem[] = [['shop', 'المحل']];
  if (!noPin) {
    marks.push({ id: 'customer', kind: 'customer', lat: order.dropoff_lat, lng: order.dropoff_lng });
    key.push(['customer', 'العميل']);
  }
  if (me) {
    marks.push({ id: 'rider', kind: 'rider', ...me });
    key.push(['rider', 'إنت']);
  }
  return (
    <StreetMap
      testID="order-map"
      startFull={startFull}
      fullAction={fullAction}
      label="خريطة الأوردر"
      height={280}
      marks={marks}
      fitKey={marks.map((m) => m.id).join()}
      legend={<MapKey items={key} />}
    />
  );
}
