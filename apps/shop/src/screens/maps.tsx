import { Button, Icon, colors, font, fontSize, radius, space, type IconName } from '@mashaweer/mobile';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import { useEffect, useRef, useState } from 'react';
import { Easing, Linking, Platform, StyleSheet, Text, View } from 'react-native';
import type { ComponentType, ReactNode } from 'react';
import MapView, { AnimatedRegion, Marker, MarkerAnimated, Polyline, type LatLng, type MapMarkerProps, type MapStyleElement } from 'react-native-maps';

// MarkerAnimated takes an AnimatedRegion as its coordinate at runtime; its typings don't say so.
const RiderMarker = MarkerAnimated as unknown as ComponentType<Omit<MapMarkerProps, 'coordinate'> & { coordinate: AnimatedRegion }>;

export type Point = { lat: number; lng: number };

/**
 * On Android the map is Google Maps, which needs an API key built into the APK: without one the
 * app closes as soon as a map opens. Expo Go brings its own key; an APK has one only when it was
 * built with GOOGLE_MAPS_API_KEY (see app.config.js). Without it we show a fallback instead.
 */
export const mapsAvailable =
  Platform.OS !== 'android' ||
  Constants.executionEnvironment === ExecutionEnvironment.StoreClient ||
  Constants.expoConfig?.extra?.googleMaps === true;

function openPlace(p: Point) {
  Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lng}`).catch(() => {});
}

function MapOff({ children }: { children: ReactNode }) {
  return (
    <View testID="map-off" style={styles.off}>
      <Icon name="map-marker-off-outline" color={colors.muted} size={28} />
      <Text style={styles.offText}>الخريطة مش شغالة في النسخة دي لسه.</Text>
      {children}
    </View>
  );
}

const toLatLng = (p: Point): LatLng => ({ latitude: p.lat, longitude: p.lng });
// About 700 m across: close enough for Google to write the names of small streets.
const NEAR = { latitudeDelta: 0.007, longitudeDelta: 0.007 };

export const PIN = { shop: colors.sign, customer: '#C0392B', courier: colors.sign } as const;

/**
 * Streets that can be read at a glance in the sun: white on a mid grey ground with a clear edge, main
 * roads yellow, dark street names. No shop and business icons, so our markers stand out.
 * (Google Maps styling; Apple Maps on iOS ignores it.)
 */
export const MAP_STYLE: MapStyleElement[] = [
  { elementType: 'geometry', stylers: [{ color: '#DDE4E7' }] },
  { elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#2F3E44' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#FFFFFF' }] },
  { featureType: 'administrative.land_parcel', stylers: [{ visibility: 'off' }] },
  { featureType: 'poi', stylers: [{ visibility: 'off' }] },
  { featureType: 'poi.park', elementType: 'geometry', stylers: [{ visibility: 'on' }, { color: '#C3DFC6' }] },
  { featureType: 'road', elementType: 'geometry.fill', stylers: [{ color: '#FFFFFF' }] },
  { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: '#A9B8BE' }] },
  { featureType: 'road', elementType: 'labels.text', stylers: [{ visibility: 'on' }] },
  { featureType: 'road.arterial', elementType: 'geometry.fill', stylers: [{ color: '#FFEDB3' }] },
  { featureType: 'road.arterial', elementType: 'geometry.stroke', stylers: [{ color: '#D9B95C' }] },
  { featureType: 'road.highway', elementType: 'geometry.fill', stylers: [{ color: '#FFD66B' }] },
  { featureType: 'road.highway', elementType: 'geometry.stroke', stylers: [{ color: '#C99A2E' }] },
  { featureType: 'transit', stylers: [{ visibility: 'off' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#A9D3E3' }] },
];

const MAP_PROPS = {
  customMapStyle: MAP_STYLE,
  toolbarEnabled: false,
  zoomControlEnabled: true,
  showsPointsOfInterests: false,
  showsBuildings: false,
  showsTraffic: false,
  showsIndoors: false,
  pitchEnabled: false,
  rotateEnabled: false,
} as const;

/** A custom-view marker must redraw once its icon font is in; after that, stop tracking for speed. */
function useSettled(ms = 600) {
  const [tracking, setTracking] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setTracking(false), ms);
    return () => clearTimeout(t);
  }, [ms]);
  return tracking;
}

/** A round badge with a white rim and a small point under it, like a sign on a post. */
function Badge({ icon, color }: { icon: IconName; color: string }) {
  return (
    <View style={styles.badgeWrap}>
      <View style={[styles.badge, { backgroundColor: color }]}>
        <Icon name={icon} color="#FFFFFF" size={18} />
      </View>
      <View style={[styles.badgeTip, { borderTopColor: color }]} />
    </View>
  );
}

function PlaceMarker({ at, kind, title, draggable, onDragEnd }: { at: Point; kind: 'shop' | 'customer'; title: string; draggable?: boolean; onDragEnd?: (p: Point) => void }) {
  const tracking = useSettled();
  return (
    <Marker
      coordinate={toLatLng(at)}
      title={title}
      anchor={{ x: 0.5, y: 1 }}
      tracksViewChanges={tracking}
      draggable={draggable}
      onDragEnd={(e) => onDragEnd?.({ lat: e.nativeEvent.coordinate.latitude, lng: e.nativeEvent.coordinate.longitude })}
    >
      <Badge icon={kind === 'shop' ? 'storefront' : 'home'} color={PIN[kind]} />
    </Marker>
  );
}

/**
 * The courier as a moped in a petrol disc with a soft halo. Each new position glides in over about the
 * time since the last one, so the rider keeps moving on the map between updates instead of jumping.
 */
function CourierMarker({ at }: { at: Point }) {
  const tracking = useSettled();
  const [region] = useState(() => new AnimatedRegion({ latitude: at.lat, longitude: at.lng, latitudeDelta: 0, longitudeDelta: 0 }));
  const last = useRef(0);
  useEffect(() => {
    const now = Date.now();
    const gap = last.current ? now - last.current : 0;
    last.current = now;
    region
      .timing({
        latitude: at.lat,
        longitude: at.lng,
        latitudeDelta: 0,
        longitudeDelta: 0,
        duration: gap ? Math.min(12000, Math.max(1200, gap * 0.9)) : 0,
        easing: Easing.linear,
        useNativeDriver: false,
        toValue: 0,
      })
      .start();
  }, [region, at.lat, at.lng]);
  return (
    <RiderMarker coordinate={region} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={tracking} title="الطيار" zIndex={10}>
      <View style={styles.halo}>
        <View style={styles.rider}>
          <Icon name="moped" color="#FFFFFF" size={22} />
        </View>
      </View>
    </RiderMarker>
  );
}

/** Remembers where the courier has been during this visit, to draw the road behind them. */
export function useTrail(p: Point | null, max = 40): Point[] {
  const [trail, setTrail] = useState<Point[]>([]);
  const [lastKey, setLastKey] = useState('');
  const key = p ? `${p.lat.toFixed(6)},${p.lng.toFixed(6)}` : '';
  if (key !== lastKey) {
    setLastKey(key);
    setTrail((t) => (p ? [...t, p].slice(-max) : []));
  }
  return trail;
}

/** Tap (or drag the pin) to put the customer's door on the map. Starts on the shop. */
export function DropoffPicker(props: { shop: Point; pin: Point | null; onPick: (p: Point) => void }) {
  if (!mapsAvailable) {
    return (
      <MapOff>
        <Text style={styles.offText}>
          {props.pin ? 'مكان العميل اتحدد من اللينك.' : 'الصق لوكيشن العميل تحت، والطيار هيفتح الطريق ليه.'}
        </Text>
        {props.pin ? <Button variant="quiet" icon="map-search-outline" title="شوف المكان على خرايط جوجل" onPress={() => openPlace(props.pin!)} /> : null}
      </MapOff>
    );
  }
  return <DropoffPickerMap {...props} />;
}

function DropoffPickerMap({ shop, pin, onPick }: { shop: Point; pin: Point | null; onPick: (p: Point) => void }) {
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
        {...MAP_PROPS}
      >
        <PlaceMarker at={shop} kind="shop" title="المحل" />
        {pin ? <PlaceMarker at={pin} kind="customer" title="العميل" draggable onDragEnd={onPick} /> : null}
      </MapView>
    </View>
  );
}

/** Shop, customer and (while the order is live) the moving courier with the road behind them. */
type TrackProps = { shop: Point; dropoff: Point | null; courier: Point | null; trail?: Point[] };

export function TrackMap(props: TrackProps) {
  if (!mapsAvailable) {
    return (
      <MapOff>
        {props.courier ? (
          <Button icon="moped" title="مكان الطيار على خرايط جوجل" onPress={() => openPlace(props.courier!)} />
        ) : null}
        {props.dropoff ? (
          <Button variant="secondary" icon="home-outline" title="مكان العميل على خرايط جوجل" onPress={() => openPlace(props.dropoff!)} />
        ) : null}
      </MapOff>
    );
  }
  return <TrackMapView {...props} />;
}

function TrackMapView({ shop, dropoff, courier, trail = [] }: TrackProps) {
  const map = useRef<MapView>(null);
  const points = [shop, dropoff, courier].filter((p): p is Point => !!p);
  // Frame everything once, and again only when the set of things on the map changes (not on every step).
  const key = [dropoff ? 'd' : '', courier ? 'c' : ''].join();
  useEffect(() => {
    if (points.length > 1) {
      map.current?.fitToCoordinates(points.map(toLatLng), {
        edgePadding: { top: 60, right: 40, bottom: 40, left: 40 },
        animated: true,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return (
    <View style={styles.frame}>
      <MapView ref={map} testID="track-map" style={styles.track} initialRegion={{ ...toLatLng(shop), ...NEAR }} {...MAP_PROPS}>
        {trail.length > 1 ? <Polyline coordinates={trail.map(toLatLng)} strokeColor={colors.sign} strokeWidth={4} lineCap="round" lineJoin="round" /> : null}
        <PlaceMarker at={shop} kind="shop" title="المحل" />
        {dropoff ? <PlaceMarker at={dropoff} kind="customer" title="العميل" /> : null}
        {courier ? <CourierMarker at={courier} /> : null}
      </MapView>
    </View>
  );
}

const KEY_ICON: Record<keyof typeof PIN, IconName> = { shop: 'storefront', customer: 'home', courier: 'moped' };

/** What the marks on the map mean. */
export function MapKey({ items }: { items: readonly (readonly [keyof typeof PIN, string])[] }) {
  if (!mapsAvailable) return null;
  return (
    <View style={styles.key}>
      {items.map(([k, label]) => (
        <View key={k} style={styles.keyItem}>
          <View style={[styles.keyDot, { backgroundColor: PIN[k] }]}>
            <Icon name={KEY_ICON[k]} color="#FFFFFF" size={12} />
          </View>
          <Text style={styles.keyText}>{label}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  off: {
    alignItems: 'stretch',
    gap: space[2],
    padding: space[4],
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  offText: { fontFamily: font.medium, fontSize: fontSize.sm, color: colors.inkSoft, textAlign: 'center' },
  frame: { borderRadius: radius.lg, overflow: 'hidden', borderWidth: 1, borderColor: colors.line },
  picker: { height: 260 },
  track: { height: 420 },
  badgeWrap: { alignItems: 'center' },
  badge: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 3,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 3,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
  },
  badgeTip: { width: 0, height: 0, borderLeftWidth: 6, borderRightWidth: 6, borderTopWidth: 8, borderLeftColor: 'transparent', borderRightColor: 'transparent', marginTop: -2 },
  halo: { width: 64, height: 64, borderRadius: 32, backgroundColor: 'rgba(10,86,119,0.18)', alignItems: 'center', justifyContent: 'center' },
  rider: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.sign,
    borderWidth: 3,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
  key: { flexDirection: 'row', flexWrap: 'wrap', gap: space[4] },
  keyItem: { flexDirection: 'row', alignItems: 'center', gap: space[1] },
  keyDot: { width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  keyText: { fontFamily: font.medium, fontSize: fontSize.sm, color: colors.inkSoft },
});
