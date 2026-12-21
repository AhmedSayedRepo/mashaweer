import { colors, font, fontSize, radius, space } from '@mashaweer/mobile';
import { useEffect, useRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import MapView, { Marker, type LatLng } from 'react-native-maps';

export type Point = { lat: number; lng: number };

const toLatLng = (p: Point): LatLng => ({ latitude: p.lat, longitude: p.lng });
// About 1.5 km across: a few streets around the shop.
const NEAR = { latitudeDelta: 0.015, longitudeDelta: 0.015 };

export const PIN = { shop: colors.sign, customer: '#C0392B', courier: '#137A3F' } as const;

/** Tap (or drag the pin) to put the customer's door on the map. Starts on the shop. */
export function DropoffPicker({ shop, pin, onPick }: { shop: Point; pin: Point | null; onPick: (p: Point) => void }) {
  const map = useRef<MapView>(null);
  // A pin that arrives from a pasted link may be off screen: bring it into view.
  useEffect(() => {
    if (pin) map.current?.animateToRegion({ ...toLatLng(pin), ...NEAR }, 300);
  }, [pin]);
  return (
    <View style={styles.frame}>
      <MapView
        ref={map}
        testID="dropoff-map"
        style={styles.picker}
        initialRegion={{ ...toLatLng(pin ?? shop), ...NEAR }}
        onPress={(e) => onPick({ lat: e.nativeEvent.coordinate.latitude, lng: e.nativeEvent.coordinate.longitude })}
        toolbarEnabled={false}
      >
        <Marker coordinate={toLatLng(shop)} pinColor={PIN.shop} title="المحل" />
        {pin ? (
          <Marker
            coordinate={toLatLng(pin)}
            pinColor={PIN.customer}
            title="العميل"
            draggable
            onDragEnd={(e) => onPick({ lat: e.nativeEvent.coordinate.latitude, lng: e.nativeEvent.coordinate.longitude })}
          />
        ) : null}
      </MapView>
    </View>
  );
}

/** Shop, customer and (while the order is live) courier, framed together. */
export function TrackMap({ shop, dropoff, courier }: { shop: Point; dropoff: Point | null; courier: Point | null }) {
  const map = useRef<MapView>(null);
  const points = [shop, dropoff, courier].filter((p): p is Point => !!p);
  const key = points.map((p) => `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`).join('|');
  useEffect(() => {
    if (points.length > 1) {
      map.current?.fitToCoordinates(points.map(toLatLng), {
        edgePadding: { top: 60, right: 60, bottom: 60, left: 60 },
        animated: true,
      });
    }
    // Refit only when a point moves.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return (
    <View style={styles.frame}>
      <MapView ref={map} testID="track-map" style={styles.track} initialRegion={{ ...toLatLng(shop), ...NEAR }} toolbarEnabled={false}>
        <Marker coordinate={toLatLng(shop)} pinColor={PIN.shop} title="المحل" />
        {dropoff ? <Marker coordinate={toLatLng(dropoff)} pinColor={PIN.customer} title="العميل" /> : null}
        {courier ? <Marker coordinate={toLatLng(courier)} pinColor={PIN.courier} title="الطيار" /> : null}
      </MapView>
    </View>
  );
}

/** Colour key under a map. */
export function MapKey({ items }: { items: readonly (readonly [keyof typeof PIN, string])[] }) {
  return (
    <View style={styles.key}>
      {items.map(([k, label]) => (
        <View key={k} style={styles.keyItem}>
          <View style={[styles.dot, { backgroundColor: PIN[k] }]} />
          <Text style={styles.keyText}>{label}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { borderRadius: radius.md, overflow: 'hidden', borderWidth: 1, borderColor: colors.line },
  picker: { height: 260 },
  track: { height: 380 },
  key: { flexDirection: 'row', flexWrap: 'wrap', gap: space[4] },
  keyItem: { flexDirection: 'row', alignItems: 'center', gap: space[1] },
  dot: { width: 10, height: 10, borderRadius: 5 },
  keyText: { fontFamily: font.regular, fontSize: fontSize.sm, color: colors.muted },
});
