import { MapKey, StreetMap, useWide, type MapKeyItem, type MapLine, type MapMark, type Point } from '@mashaweer/mobile';
import { color, tr } from '@mashaweer/shared';
import { useMemo, useState } from 'react';

export type { Point };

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
export function DropoffPicker({ shop, pin, look, onPick }: { shop: Point; pin: Point | null; look?: Point | null; onPick: (p: Point) => void }) {
  const marks: MapMark[] = [{ id: 'shop', kind: 'shop', ...shop }];
  if (pin) marks.push({ id: 'customer', kind: 'customer', draggable: true, ...pin });
  const wide = useWide();
  // A pin that arrives from a link may be off screen: bring it into view. Without one, the street that was chosen.
  const focus = useMemo(() => (pin ? { ...pin } : look ? { ...look } : null), [pin, look]);
  return (
    <StreetMap
      testID="dropoff-map"
      label={tr('خريطة مكان العميل')}
      height={wide ? 440 : 260}
      marks={marks}
      fitKey="shop"
      focus={focus}
      onPress={onPick}
      onMoved={(_, p) => onPick(p)}
      legend={<MapKey items={[['shop', tr('المحل')], ['customer', tr('العميل')]]} />}
    />
  );
}

type TrackProps = { shop: Point; dropoff: Point | null; courier: Point | null; trail?: Point[] };

/** Shop, customer and (while the order is live) the moving courier with the road behind them. */
export function TrackMap({ shop, dropoff, courier, trail = [] }: TrackProps) {
  const wide = useWide();
  const marks: MapMark[] = [{ id: 'shop', kind: 'shop', ...shop }];
  const key: MapKeyItem[] = [['shop', tr('المحل')]];
  if (dropoff) {
    marks.push({ id: 'customer', kind: 'customer', ...dropoff });
    key.push(['customer', tr('العميل')]);
  }
  if (courier) {
    marks.push({ id: 'rider', kind: 'rider', ...courier });
    key.push(['rider', tr('الطيار')]);
  }
  const lines: MapLine[] = trail.length > 1 ? [{ points: trail, color: color.sign, weight: 5 }] : [];
  return (
    <StreetMap
      testID="track-map"
      label={tr('خريطة الأوردر')}
      height={wide ? 620 : 420}
      marks={marks}
      lines={lines}
      // Frame everything again only when the set of things on the map changes, not on every step.
      fitKey={marks.map((m) => m.id).join()}
      legend={<MapKey items={key} />}
    />
  );
}
