import { turnTo, type Heading, tr } from '@mashaweer/shared';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { colors, radius, space } from '../theme';
import { Button, Icon, type IconName } from '../ui';
import { MapFrame, type MapFrameHandle } from './MapFrame';
import type { MapEvent, MapLine, MapMark, MapView, Point } from './types';

export type StreetMapProps = {
  /** What a screen reader calls the map. */
  label: string;
  marks: MapMark[];
  lines?: MapLine[];
  /** Everything is brought into view when this changes. */
  fitKey: string;
  /** Moves the map here each time a new object is given. */
  focus?: (Point & { zoom?: number }) | null;
  height: number;
  /** Comes up already on the whole screen. */
  startFull?: boolean;
  /** A main button under the full screen map, above the one that closes it. */
  fullAction?: ReactNode;
  onPress?: (p: Point) => void;
  onMark?: (id: string) => void;
  onMoved?: (id: string, p: Point) => void;
  /** What the marks mean: under the map, and under it in full screen too. */
  legend?: ReactNode;
  /** For a small map: the legend is left to the full screen. */
  legendOnFullOnly?: boolean;
  testID?: string;
  /** Only to look at: no buttons, and a touch passes it by. */
  still?: boolean;
};

/** The dashboard's street map in the apps, with a button that opens it on the whole screen. */
export function StreetMap(given: StreetMapProps) {
  // Here and not in the pane: the full screen map then faces the same way as the small one.
  const props = { ...given, marks: useTurned(given.marks) };
  const { height, legend, testID, label, onMark } = props;
  const [full, setFull] = useState(!!given.startFull);
  // The place and zoom pass from one map to the other, so the person keeps what they were looking at.
  const [view, setView] = useState<MapView | null>(null);
  const seen = useRef<MapView | null>(null);
  const toggle = (on: boolean) => {
    setView(seen.current && { ...seen.current });
    setFull(on);
  };
  return (
    <View style={{ gap: space[2] }}>
      <View testID={testID} style={[styles.frame, { height }]} pointerEvents={props.still ? 'none' : 'auto'}>
        <MapPane {...props} view={full ? null : view} onView={(v) => !full && (seen.current = v)} full={false} onFull={() => toggle(true)} />
      </View>
      {props.legendOnFullOnly ? null : legend}
      <Modal visible={full} animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={() => toggle(false)}>
        <SafeAreaProvider>
          <SafeAreaView style={styles.page} testID="map-full" accessibilityLabel={label}>
            {full ? (
              <View style={styles.fill}>
                <MapPane
                  {...props}
                  view={view}
                  onView={(v) => (seen.current = v)}
                  // What the mark opens is a screen behind this one.
                  onMark={onMark && ((id) => (toggle(false), onMark(id)))}
                  full
                  onFull={() => toggle(false)}
                />
              </View>
            ) : null}
            <View style={styles.foot}>
              {legend}
              {props.fullAction}
              <Button testID="map-full-done" variant={props.fullAction ? 'secondary' : 'primary'} title={tr('تمام')} onPress={() => toggle(false)} />
            </View>
          </SafeAreaView>
        </SafeAreaProvider>
      </Modal>
    </View>
  );
}

/** Faces each courier's motorcycle towards where it went since the positions seen before. */
function useTurned(marks: MapMark[]): MapMark[] {
  const [seen, setSeen] = useState<Record<string, Heading>>({});
  const next = { ...seen };
  let changed = false;
  const turned = marks.map((m) => {
    if (!(m.kind === 'rider' || (m.kind === 'name' && m.moto))) return m;
    const h = turnTo(seen[m.id], m.lat, m.lng);
    if (h !== seen[m.id]) {
      next[m.id] = h;
      changed = true;
    }
    return { ...m, deg: Math.round(h.deg) };
  });
  if (changed) setSeen(next);
  return turned;
}

type PaneProps = StreetMapProps & { view: MapView | null; onView: (v: MapView) => void; full: boolean; onFull: () => void };

function MapPane({ label, marks, lines = [], fitKey, focus, view, onView, onPress, onMark, onMoved, full, onFull, still }: PaneProps) {
  const frame = useRef<MapFrameHandle>(null);
  // Counts the times the page came up: it starts empty each time.
  const [ready, setReady] = useState(0);
  const drawing = JSON.stringify({ marks, lines, fitKey });

  useEffect(() => {
    if (ready && still) frame.current?.send({ type: 'still' });
  }, [ready, still]);
  useEffect(() => {
    if (ready && view) frame.current?.send({ type: 'start', view });
  }, [ready, view]);
  useEffect(() => {
    if (ready) frame.current?.send({ type: 'draw', ...(JSON.parse(drawing) as { marks: MapMark[]; lines: MapLine[]; fitKey: string }) });
  }, [ready, drawing]);
  useEffect(() => {
    if (ready && focus) frame.current?.send({ type: 'go', view: { lat: focus.lat, lng: focus.lng, zoom: focus.zoom ?? 17 }, animate: true });
    // A page that comes up later starts from what the person was looking at, not from an old request.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus]);

  function onEvent(e: MapEvent) {
    if (e.type === 'ready') setReady((n) => n + 1);
    else if (e.type === 'view') onView({ lat: e.lat, lng: e.lng, zoom: e.zoom });
    else if (e.type === 'press') onPress?.({ lat: e.lat, lng: e.lng });
    else if (e.type === 'mark') onMark?.(e.id);
    else onMoved?.(e.id, { lat: e.lat, lng: e.lng });
  }

  return (
    <>
      <MapFrame ref={frame} label={label} onEvent={onEvent} />
      {still ? null : (
        <View style={styles.tools} pointerEvents="box-none">
          <Tool
            testID={full ? 'map-shrink' : 'map-expand'}
            icon={full ? 'fullscreen-exit' : 'fullscreen'}
            label={full ? tr('صغّر الخريطة') : tr('الخريطة على الشاشة كلها')}
            onPress={onFull}
          />
          <Tool icon="crosshairs-gps" label={tr('اعرض الكل')} onPress={() => frame.current?.send({ type: 'fit' })} />
        </View>
      )}
    </>
  );
}

function Tool({ icon, label, onPress, testID }: { icon: IconName; label: string; onPress: () => void; testID?: string }) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={4}
      onPress={onPress}
      style={({ pressed }) => [styles.tool, pressed && { backgroundColor: colors.signTint }]}
    >
      <Icon name={icon} size={24} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  frame: { borderRadius: radius.lg, overflow: 'hidden', borderWidth: 1, borderColor: colors.line, backgroundColor: '#EEF2F3' },
  page: { flex: 1, backgroundColor: colors.surfaceSolid },
  fill: { flex: 1 },
  foot: { padding: space[4], gap: space[3] },
  tools: { position: 'absolute', top: 10, start: 10, gap: space[2] },
  tool: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceSolid,
    elevation: 3,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
  },
});
