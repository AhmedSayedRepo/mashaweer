import { StreetMap, colors, type MapLine, type MapMark } from '@mashaweer/mobile';
import type { ReactNode } from 'react';
import type { MapCourier, MapOrder } from '../lib/data';
import { courierKind, KIND_COLOR, ORDER_PIN, type MapFocus } from './mapModel';
import { tr } from '@mashaweer/shared';

type Props = {
  couriers: MapCourier[];
  orders: MapOrder[];
  focus?: MapFocus;
  now: number;
  onCourier?: (id: string) => void;
  onOrder?: (id: string) => void;
  legend?: ReactNode;
  height?: number;
  label?: string;
  testID?: string;
};

/** Couriers and moving orders, drawn as on the dashboard's map. A name opens its page. */
export function LiveMap({ couriers, orders, focus, now, onCourier, onOrder, legend, height = 420, label = tr('خريطة الطيارين والأوردرات'), testID = 'live-map' }: Props) {
  const placed = couriers.filter((c) => c.lat != null && c.lng != null);
  const byId = new Map(placed.map((c) => [c.courier_id, { lat: c.lat!, lng: c.lng! }]));
  const marks: MapMark[] = [];
  const lines: MapLine[] = [];
  for (const o of orders) {
    const shop = { lat: o.shop_lat, lng: o.shop_lng };
    const dropoff = { lat: o.dropoff_lat, lng: o.dropoff_lng };
    const courier = o.courier_id ? byId.get(o.courier_id) : undefined;
    lines.push(
      courier
        ? { points: [courier, dropoff], color: colors.accent }
        : { points: [shop, dropoff], color: ORDER_PIN.waiting, dashed: true, weight: 2 },
    );
    marks.push({ id: `shop:${o.order_id}`, kind: 'name', text: o.shop_name, color: ORDER_PIN.shop, ...shop });
    marks.push({
      id: `drop:${o.order_id}`,
      kind: 'dot',
      color: o.status === 'requested' ? ORDER_PIN.waiting : ORDER_PIN.moving,
      ...dropoff,
    });
  }
  for (const c of placed) {
    const k = courierKind(c, now);
    marks.push({
      id: `courier:${c.courier_id}`,
      kind: 'name',
      text: (c.full_name || '').trim().split(/\s+/)[0] || c.plate_number || tr('طيار'),
      color: KIND_COLOR[k.kind],
      faded: k.stale,
      above: true,
      moto: true,
      lat: c.lat!,
      lng: c.lng!,
    });
  }
  return (
    <StreetMap
      testID={testID}
      label={label}
      height={height}
      marks={marks}
      lines={lines}
      // Fit again only when what is on the map changes, not on every position update.
      fitKey={`${placed.length}:${orders.length}`}
      focus={focus}
      onMark={(mark) => {
        const [kind, id] = mark.split(':') as [string, string];
        if (kind === 'courier') onCourier?.(id);
        else onOrder?.(id);
      }}
      legend={legend}
    />
  );
}
