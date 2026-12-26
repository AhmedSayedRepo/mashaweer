import { colors, font, fontSize, space, type ScreenScroll, glass } from '@mashaweer/mobile';
import { minutesAgoAr, tr } from '@mashaweer/shared';
import { useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { MapData } from '../lib/data';
import {
  AppHeader,
  Badge,
  Btn,
  Empty,
  kit,
  LoadError,
  Page,
  PhoneLink,
  Row,
  Section,
  Spinner,
  ZoneTag,
} from '../ui/kit';
import { LiveMap } from '../ui/LiveMap';
import { courierKind, KIND_AR, KIND_COLOR, ORDER_PIN, type CourierKind, type MapFocus } from '../ui/mapModel';

const KIND_TONE = { busy: 'ok', free: 'ok', off: 'none' } as const;

/** Where every courier is and which orders are moving, with the couriers listed under the map. */
export function MapScreen({
  data,
  now,
  error,
  refreshing,
  onRefresh,
  onOpenCourier,
  onOpenOrder,
}: {
  data: MapData | null;
  now: number;
  error?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  onOpenCourier: (id: string) => void;
  onOpenOrder: (id: string) => void;
}) {
  const [focus, setFocus] = useState<MapFocus>(null);
  const page = useRef<ScreenScroll>(null);
  // The buttons are in the lists under the map, where the map is scrolled off the screen: back up to it.
  const show = (lat: number, lng: number) => {
    setFocus({ lat, lng, at: Date.now() });
    page.current?.scrollTo({ y: 0, animated: true });
  };
  if (!data) {
    return (
      <View style={{ flex: 1, ...glass.page }}>
        <AppHeader title={tr('الخريطة')} />
        {error ? <LoadError show /> : <Spinner />}
      </View>
    );
  }
  const counts: Record<CourierKind, number> = { busy: 0, free: 0, off: 0 };
  for (const c of data.couriers) counts[courierKind(c, now).kind] += 1;
  const waiting = data.orders.filter((o) => o.status === 'requested');
  const order: Record<CourierKind, number> = { free: 0, busy: 1, off: 2 };
  const couriers = [...data.couriers].sort(
    (a, b) => order[courierKind(a, now).kind] - order[courierKind(b, now).kind],
  );

  return (
    <View style={{ flex: 1, ...glass.page }}>
      <AppHeader
        title={tr('الخريطة')}
        meta={tr('{0} متاح، {1} في أوردر، {2} أوردر شغال', counts.free, counts.busy, data.orders.length)}
      />
      <Page scroller={page} refreshing={refreshing} onRefresh={onRefresh}>
        <LoadError show={!!error} />
        <LiveMap
          couriers={data.couriers}
          orders={data.orders}
          focus={focus}
          now={now}
          onCourier={onOpenCourier}
          onOrder={onOpenOrder}
          legend={
            <View style={s.legend}>
              <Key color={KIND_COLOR.free} label={tr('طيار متاح')} round />
              <Key color={KIND_COLOR.busy} label={tr('طيار في أوردر')} round />
              <Key color={KIND_COLOR.off} label={tr('مش متاح')} round />
              <Key color={ORDER_PIN.shop} label={tr('محل')} />
              <Key color={ORDER_PIN.waiting} label={tr('مكان العميل')} round />
            </View>
          }
        />

        {waiting.length > 0 ? (
          <Section title={tr('أوردرات مستنية طيار')} count={waiting.length} tone="warn">
            {waiting.map((o) => (
              <Row
                key={o.order_id}
                title={o.shop_name}
                lines={[o.dropoff_address, tr('اتطلب {0}', minutesAgoAr(o.requested_at, now))]}
                onPress={() => onOpenOrder(o.order_id)}
                actions={
                  <Btn
                    small
                    variant="quiet"
                    icon="locate-outline"
                    title={tr('وريني على الخريطة')}
                    onPress={() => show(o.shop_lat, o.shop_lng)}
                  />
                }
              />
            ))}
          </Section>
        ) : null}

        <Section title={tr('الطيارين')} count={data.couriers.length}>
          {data.couriers.length === 0 ? <Empty icon="bicycle" title={tr('مفيش طيارين متوافق عليهم لسه')} /> : null}
          {couriers.map((c) => {
            const k = courierKind(c, now);
            return (
              <Row
                key={c.courier_id}
                title={c.full_name || tr('طيار {0}', c.plate_number)}
                badge={
                  <Badge tone={k.silent ? 'bad' : k.stale && k.kind !== 'off' ? 'warn' : KIND_TONE[k.kind]}>
                    {k.silent ? tr('{0}، ومكانه مش واصل', KIND_AR[k.kind]) : KIND_AR[k.kind]}
                  </Badge>
                }
                lines={[
                  c.seen_at ? tr('آخر مكان {0}', minutesAgoAr(c.seen_at, now)) : tr('لسه مبعتش مكانه'),
                  c.has_day_pass ? null : tr('لسه ما دفعش رسوم النهارده'),
                ]}
                meta={
                  <>
                    <ZoneTag name={c.zone_name} />
                    <PhoneLink value={c.phone} />
                  </>
                }
                onPress={() => onOpenCourier(c.courier_id)}
                actions={
                  c.lat != null && c.lng != null ? (
                    <View style={kit.inline}>
                      <Btn
                        small
                        variant="quiet"
                        icon="locate-outline"
                        title={tr('وريني على الخريطة')}
                        onPress={() => show(c.lat!, c.lng!)}
                      />
                    </View>
                  ) : undefined
                }
              />
            );
          })}
        </Section>
      </Page>
    </View>
  );
}

function Key({ color, label, round }: { color: string; label: string; round?: boolean }) {
  return (
    <View style={s.key}>
      <View style={[s.dot, { backgroundColor: color, borderRadius: round ? 6 : 2 }]} />
      <Text style={s.keyText}>{label}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: space[3] },
  key: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 12, height: 12 },
  keyText: { fontFamily: font.regular, fontSize: fontSize.sm, color: colors.muted },
});
