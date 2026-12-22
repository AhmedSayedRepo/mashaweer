'use client';

import 'leaflet/dist/leaflet.css';
import type * as Leaflet from 'leaflet';
import Link from 'next/link';
import { useActionState, useEffect, useId, useRef, useState } from 'react';
import { saveZone, type ActionState } from '@/app/actions';
import { Feedback } from '@/app/forms';
import { boundaryPoints, pointsToBoundary, type Point } from '@mashaweer/shared';
import { FullMapButton, HOME, streets, useFullMap } from '@/components/street-map';
import type { Zone } from '@/lib/data';

/** Name, open or closed, and the border: a press on the map adds a corner, a drag moves one. */
export function ZoneEditor({ zone }: { zone: Zone | null }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(saveZone, {});
  const nameId = useId();
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<Leaflet.Map | null>(null);
  const layer = useRef<Leaflet.LayerGroup | null>(null);
  const L = useRef<typeof Leaflet | null>(null);
  const [ready, setReady] = useState(false);
  const full = useFullMap(map);
  const [points, setPoints] = useState<Point[]>(() => boundaryPoints(zone?.boundary));
  const first = useRef(points);

  useEffect(() => {
    let cancelled = false;
    import('leaflet').then((mod) => {
      if (cancelled || !box.current || map.current) return;
      L.current = mod;
      const m = mod.map(box.current).setView(HOME, 14);
      streets(mod, m);
      if (first.current.length) m.fitBounds(mod.latLngBounds(first.current), { padding: [30, 30] });
      m.on('click', (e) => setPoints((p) => [...p, [e.latlng.lat, e.latlng.lng]]));
      layer.current = mod.layerGroup().addTo(m);
      map.current = m;
      setReady(true);
    });
    return () => {
      cancelled = true;
      map.current?.remove();
      map.current = null;
    };
  }, []);

  useEffect(() => {
    const mod = L.current;
    const g = layer.current;
    if (!ready || !mod || !g) return;
    g.clearLayers();
    if (points.length > 1) mod.polygon(points, { color: '#0A5677', weight: 3, fillOpacity: 0.12, interactive: false }).addTo(g);
    points.forEach((at, i) => {
      const corner = mod
        .marker(at, { draggable: true, title: `نقطة ${i + 1}`, icon: mod.divIcon({ className: 'pin-wrap', iconSize: [0, 0], html: '<span class="zone-corner"></span>' }) })
        .addTo(g);
      corner.on('dragend', () => {
        const { lat, lng } = corner.getLatLng();
        setPoints((p) => p.map((old, n) => (n === i ? [lat, lng] : old)));
      });
    });
  }, [ready, points]);

  return (
    <form action={action} className="security-body" key={JSON.stringify(state.values)}>
      <input type="hidden" name="id" value={zone?.id ?? ''} />
      <input type="hidden" name="boundary" value={JSON.stringify(pointsToBoundary(points))} />
      <div className="field">
        <label className="field-label" htmlFor={nameId}>
          اسم المنطقة
        </label>
        <input id={nameId} name="name" type="text" minLength={2} maxLength={60} required defaultValue={state.values?.name ?? zone?.name} />
      </div>
      <label className="check-row">
        <input type="checkbox" name="active" defaultChecked={state.values ? state.values.active === 'on' : (zone?.is_active ?? true)} />
        <span>
          <strong>مفتوحة للتسجيل</strong>
          <span className="muted">محلات وطيارين جداد يقدروا يختاروها. قفلها مبيوقفش اللي مسجّلين فيها.</span>
        </span>
      </label>
      <p className="muted">
        الحدود: دوس على الخريطة عند كل ركن بالترتيب، واسحب أي نقطة تنقلها.
        {points.length > 0 && points.length < 3 ? ' لازم 3 نقط على الأقل.' : ` ${points.length} نقطة.`}
      </p>
      <div className={full.className}>
        <div ref={box} className="map-canvas zone-canvas" role="region" aria-label="خريطة حدود المنطقة" />
        <div className="map-tools">
          <FullMapButton full={full} />
        </div>
      </div>
      <div className="actions">
        <button type="button" className="btn btn-quiet btn-sm" disabled={!points.length} onClick={() => setPoints((p) => p.slice(0, -1))}>
          شيل آخر نقطة
        </button>
        <button type="button" className="btn btn-quiet btn-sm" disabled={!points.length} onClick={() => setPoints([])}>
          امسح الحدود
        </button>
      </div>
      <Feedback state={state} />
      <div className="actions">
        <button className="btn btn-primary" disabled={pending || points.length === 1 || points.length === 2}>
          {pending ? 'بيحفظ…' : 'احفظ المنطقة'}
        </button>
        <Link className="btn btn-quiet" href="/settings">
          اقفل
        </Link>
      </div>
    </form>
  );
}
