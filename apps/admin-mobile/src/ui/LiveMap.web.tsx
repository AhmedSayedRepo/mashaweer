import { colors, font, fontSize } from '@mashaweer/mobile';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { MapCourier, MapOrder } from '../lib/data';
import { courierKind, KIND_COLOR, ORDER_PIN, type MapFocus } from './mapModel';

/**
 * Web stand-in for the map (react-native-maps has no web build). Only used for screenshots in a
 * browser: points are laid out on a plain grid in their real relative positions.
 */
export function LiveMap({
  couriers,
  orders,
  now,
  onCourier,
  onOrder,
  height = 380,
}: {
  couriers: MapCourier[];
  orders: MapOrder[];
  focus: MapFocus;
  now: number;
  onCourier: (id: string) => void;
  onOrder: (id: string) => void;
  height?: number;
}) {
  const placed = couriers.filter((c) => c.lat != null && c.lng != null);
  const pts = [
    ...placed.map((c) => [c.lat!, c.lng!]),
    ...orders.flatMap((o) => [
      [o.shop_lat, o.shop_lng],
      [o.dropoff_lat, o.dropoff_lng],
    ]),
  ];
  const lats = pts.map((p) => p[0]!);
  const lngs = pts.map((p) => p[1]!);
  const [minLat, maxLat, minLng, maxLng] = [
    Math.min(...lats),
    Math.max(...lats),
    Math.min(...lngs),
    Math.max(...lngs),
  ];
  const pos = (lat: number, lng: number) => ({
    left: `${8 + ((lng - minLng) / (maxLng - minLng || 1)) * 84}%` as const,
    top: `${8 + ((maxLat - lat) / (maxLat - minLat || 1)) * 84}%` as const,
  });
  return (
    <View style={[s.frame, { height }]}>
      {Array.from({ length: 9 }).map((_, i) => (
        <View
          key={`h${i}`}
          style={[s.road, { top: `${i * 12.5}%`, left: 0, right: 0, height: i % 3 === 1 ? 6 : 2 }]}
        />
      ))}
      {Array.from({ length: 9 }).map((_, i) => (
        <View
          key={`v${i}`}
          style={[s.road, { left: `${i * 12.5}%`, top: 0, bottom: 0, width: i % 3 === 2 ? 6 : 2 }]}
        />
      ))}
      {orders.map((o) => (
        <Pressable
          key={`s${o.order_id}`}
          onPress={() => onOrder(o.order_id)}
          style={[
            s.pin,
            pos(o.shop_lat, o.shop_lng),
            { backgroundColor: ORDER_PIN[o.status === 'requested' ? 'waiting' : 'moving'] },
          ]}
        >
          <Text style={s.pinText}>م</Text>
        </Pressable>
      ))}
      {orders.map((o) => (
        <View
          key={`d${o.order_id}`}
          style={[s.pin, pos(o.dropoff_lat, o.dropoff_lng), { backgroundColor: ORDER_PIN.dropoff }]}
        >
          <Text style={s.pinText}>ع</Text>
        </View>
      ))}
      {placed.map((c) => {
        const k = courierKind(c, now);
        return (
          <Pressable
            key={c.courier_id}
            onPress={() => onCourier(c.courier_id)}
            style={[s.courierWrap, pos(c.lat!, c.lng!)]}
          >
            <View
              style={[s.courier, { backgroundColor: KIND_COLOR[k.kind] }, k.stale && { opacity: 0.45 }]}
            />
            <Text style={s.courierName}>{(c.full_name || '').split(' ')[0]}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  frame: {
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: '#EAF0EC',
  },
  road: { position: 'absolute', backgroundColor: '#FFFFFF' },
  pin: {
    position: 'absolute',
    width: 24,
    height: 24,
    marginLeft: -12,
    marginTop: -12,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#fff',
  },
  pinText: { color: '#fff', fontFamily: font.heavy, fontSize: 11 },
  courierWrap: { position: 'absolute', marginLeft: -11, marginTop: -11, alignItems: 'center' },
  courier: { width: 22, height: 22, borderRadius: 11, borderWidth: 3, borderColor: '#fff' },
  courierName: {
    fontFamily: font.semibold,
    fontSize: fontSize.xs,
    color: colors.ink,
    backgroundColor: 'rgba(255,255,255,0.85)',
    paddingHorizontal: 4,
    borderRadius: 4,
    marginTop: 2,
  },
});
