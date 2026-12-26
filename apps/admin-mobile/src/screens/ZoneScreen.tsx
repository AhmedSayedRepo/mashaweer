import { colors, space, StreetMap, type MapLine, type MapMark, glass } from '@mashaweer/mobile';
import { boundaryPoints, pointsToBoundary, type Point, tr } from '@mashaweer/shared';
import { useState } from 'react';
import { View } from 'react-native';
import { saveZone, type Zone } from '../lib/data';
import { AppHeader, Btn, Input, kit, Muted, Note, Page, SwitchRow } from '../ui/kit';

/** Name, open or closed, and the border: a press on the map adds a corner, a drag moves one. */
export function ZoneScreen({ zone, onBack, onSaved }: { zone: Zone | null; onBack: () => void; onSaved: () => void }) {
  const [name, setName] = useState(zone?.name ?? '');
  const [active, setActive] = useState(zone?.is_active ?? true);
  const [points, setPoints] = useState<Point[]>(() => boundaryPoints(zone?.boundary));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const marks: MapMark[] = points.map(([lat, lng], i) => ({ id: `${i}`, kind: 'dot', color: colors.accent, draggable: true, lat, lng }));
  const ring = points.map(([lat, lng]) => ({ lat, lng }));
  const lines: MapLine[] = ring.length > 1 ? [{ points: ring.length > 2 ? [...ring, ring[0]!] : ring, color: colors.accent }] : [];
  const few = points.length === 1 || points.length === 2;

  async function save() {
    if (name.trim().length < 2) return setError(tr('اكتب اسم المنطقة.'));
    setBusy(true);
    setError('');
    const err = await saveZone({ id: zone?.id ?? null, name, active, boundary: pointsToBoundary(points) });
    setBusy(false);
    if (err) return setError(err);
    onSaved();
    onBack();
  }

  return (
    <View style={{ flex: 1, ...glass.page }}>
      <AppHeader title={zone ? tr('تعديل {0}', zone.name) : tr('منطقة جديدة')} onBack={onBack} />
      <Page>
        <Input label={tr('اسم المنطقة')} value={name} onChange={setName} max={60} />
        <SwitchRow title={tr('مفتوحة للتسجيل')} hint={tr('محلات وطيارين جداد يقدروا يختاروها. قفلها مبيوقفش اللي مسجّلين فيها.')} value={active} onChange={setActive} />
        <Muted>{tr('الحدود: دوس على الخريطة عند كل ركن بالترتيب، واسحب أي نقطة تنقلها.{0}', few ? tr(' لازم 3 نقط على الأقل.') : tr(' {0} نقطة.', points.length))}</Muted>
        <StreetMap
          testID="zone-map"
          label={tr('خريطة حدود المنطقة')}
          height={340}
          marks={marks}
          lines={lines}
          fitKey={zone?.id ?? 'new'}
          onPress={(p) => setPoints((old) => [...old, [p.lat, p.lng]])}
          onMoved={(id, p) => setPoints((old) => old.map((x, i) => (i === Number(id) ? [p.lat, p.lng] : x)))}
        />
        <View style={{ gap: space[2] }}>
          <View style={kit.inline}>
            <Btn small grow variant="quiet" title={tr('شيل آخر نقطة')} disabled={!points.length} onPress={() => setPoints((p) => p.slice(0, -1))} />
            <Btn small grow variant="quiet" title={tr('امسح الحدود')} disabled={!points.length} onPress={() => setPoints([])} />
          </View>
          {error ? <Note tone="bad">{error}</Note> : null}
          <Btn title={tr('احفظ المنطقة')} busy={busy} disabled={few} onPress={save} />
        </View>
      </Page>
    </View>
  );
}
