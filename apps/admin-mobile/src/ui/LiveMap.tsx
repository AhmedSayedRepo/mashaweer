import { Body, colors, mapsAvailable, Panel } from '@mashaweer/mobile';
import { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import MapView, { Marker, Polyline } from 'react-native-maps';
import type { MapCourier, MapOrder } from '../lib/data';
import { courierKind, HOME, KIND_COLOR, ORDER_PIN, type MapFocus } from './mapModel';

type Props = {
  couriers: MapCourier[];
  orders: MapOrder[];
  focus: MapFocus;
  now: number;
  onCourier: (id: string) => void;
  onOrder: (id: string) => void;
  height?: number;
};

/** Couriers and moving orders on Google Maps, or a line of text in an APK that was built without a Maps key. */
export function LiveMap(props: Props) {
  if (mapsAvailable) return <LiveMapView {...props} />;
  return (
    <Panel>
      <Body muted>الخريطة مش شغالة في النسخة دي. الطيارين والأوردرات مكتوبين تحت.</Body>
    </Panel>
  );
}

function LiveMapView({
  couriers,
  orders,
  focus,
  now,
  onCourier,
  onOrder,
  height = 380,
}: Props) {
  const map = useRef<MapView>(null);
  const placed = couriers.filter((c) => c.lat != null && c.lng != null);
  const fitKey = `${placed.length}:${orders.length}`;

  useEffect(() => {
    const pts = [
      ...placed.map((c) => ({ latitude: c.lat!, longitude: c.lng! })),
      ...orders.flatMap((o) => [
        { latitude: o.shop_lat, longitude: o.shop_lng },
        { latitude: o.dropoff_lat, longitude: o.dropoff_lng },
      ]),
    ];
    if (pts.length > 1)
      map.current?.fitToCoordinates(pts, {
        edgePadding: { top: 50, right: 50, bottom: 50, left: 50 },
        animated: true,
      });
    // Refit only when what is on the map changes, not on every position update.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitKey]);

  useEffect(() => {
    if (focus)
      map.current?.animateToRegion(
        { latitude: focus.lat, longitude: focus.lng, latitudeDelta: 0.01, longitudeDelta: 0.01 },
        300,
      );
  }, [focus]);

  return (
    <View style={[s.frame, { height }]}>
      <MapView
        ref={map}
        style={StyleSheet.absoluteFill}
        initialRegion={{ latitude: HOME.lat, longitude: HOME.lng, latitudeDelta: 0.04, longitudeDelta: 0.04 }}
        toolbarEnabled={false}
      >
        {orders.map((o) => (
          <Polyline
            key={`l-${o.order_id}`}
            coordinates={[
              { latitude: o.shop_lat, longitude: o.shop_lng },
              { latitude: o.dropoff_lat, longitude: o.dropoff_lng },
            ]}
            strokeColor={ORDER_PIN[o.status === 'requested' ? 'waiting' : 'moving']}
            strokeWidth={2}
            lineDashPattern={[6, 6]}
          />
        ))}
        {orders.map((o) => (
          <Marker
            key={`s-${o.order_id}`}
            coordinate={{ latitude: o.shop_lat, longitude: o.shop_lng }}
            pinColor={ORDER_PIN[o.status === 'requested' ? 'waiting' : 'moving']}
            title={o.shop_name}
            description={o.status === 'requested' ? 'مستني طيار' : 'مع طيار'}
            onCalloutPress={() => onOrder(o.order_id)}
          />
        ))}
        {orders.map((o) => (
          <Marker
            key={`d-${o.order_id}`}
            coordinate={{ latitude: o.dropoff_lat, longitude: o.dropoff_lng }}
            pinColor={ORDER_PIN.dropoff}
            title={`العميل: ${o.shop_name}`}
            description={o.dropoff_address ?? undefined}
            onCalloutPress={() => onOrder(o.order_id)}
          />
        ))}
        {placed.map((c) => {
          const k = courierKind(c, now);
          return (
            <Marker
              key={`c-${c.courier_id}`}
              coordinate={{ latitude: c.lat!, longitude: c.lng! }}
              title={c.full_name || c.plate_number || 'طيار'}
              description={k.label}
              onCalloutPress={() => onCourier(c.courier_id)}
            >
              <View style={[s.courier, { backgroundColor: KIND_COLOR[k.kind] }, k.stale && s.stale]} />
            </Marker>
          );
        })}
      </MapView>
    </View>
  );
}

const s = StyleSheet.create({
  frame: {
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.signTint,
  },
  courier: { width: 22, height: 22, borderRadius: 11, borderWidth: 3, borderColor: '#fff' },
  stale: { opacity: 0.45 },
});
