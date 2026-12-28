'use client';

import 'leaflet/dist/leaflet.css';
import { distanceMeters, formatDistanceAr, isSilentCourier, minutesAgoAr, ORDER_STATUS_AR, RIDER_SVG, turnTo, type Heading } from '@mashaweer/shared';
import type * as Leaflet from 'leaflet';
import { Crosshair } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AssignForm, type CourierOption } from '@/app/forms';
import type { MapCourier, MapOrder } from '@/lib/data';
import { FullMapButton, HOME, streets, useFullMap } from './street-map';
import { Badge, Phone } from './ui';

/** A position older than this is shown as stale: the app may be closed or offline. */
const STALE_MS = 5 * 60_000;
/** How long a courier takes to glide from the old position to the new one. */
const GLIDE_MS = 800;
/** A jump longer than this is a phone that was away, not a ride: the mark just moves. */
const FAR_M = 1500;

/** One courier's mark, kept from refresh to refresh so that it can move instead of being drawn again. */
type Mark = { marker: Leaflet.Marker; html: string; heading: Heading; deg: number; road?: Leaflet.Polyline; frame: number };

/** Moves a mark, its road line and the way it faces to the new position, over GLIDE_MS. */
function glide(mark: Mark, to: Leaflet.LatLng, drop?: Leaflet.LatLng) {
  cancelAnimationFrame(mark.frame);
  const from = mark.marker.getLatLng();
  const fromDeg = mark.deg;
  const toDeg = mark.heading.deg;
  const jump = document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches || distanceMeters(from, to) > FAR_M;
  const began = performance.now();
  const step = (at: number) => {
    const u = jump ? 1 : Math.min(1, Math.max(0, (at - began) / GLIDE_MS));
    const e = u < 0.5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2;
    const here: [number, number] = [from.lat + (to.lat - from.lat) * e, from.lng + (to.lng - from.lng) * e];
    mark.marker.setLatLng(here);
    if (drop) mark.road?.setLatLngs([here, drop]);
    // The turn is over in the first quarter of the way, as a motorcycle turns and then goes.
    mark.deg = fromDeg + (toDeg - fromDeg) * Math.min(1, u * 4);
    const moto = mark.marker.getElement()?.querySelector<HTMLElement>('.pin-moto');
    if (moto) moto.style.transform = `rotate(${Math.round(mark.deg)}deg)`;
    if (u < 1) mark.frame = requestAnimationFrame(step);
  };
  step(began);
}

type Kind = 'busy' | 'free' | 'off';
const KIND_AR: Record<Kind, string> = { busy: 'في أوردر', free: 'متاح', off: 'مش متاح' };

function kindOf(c: MapCourier): Kind {
  if (c.active_order) return 'busy';
  return c.is_available ? 'free' : 'off';
}

function firstName(c: MapCourier) {
  return (c.full_name || '').trim().split(/\s+/)[0] || c.plate_number || 'طيار';
}

function esc(s: string) {
  return s.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
}

const hasPoint = (c: MapCourier) => c.lat != null && c.lng != null;

/** On shift, and the position stopped arriving. The map only gets approved couriers. */
const isSilent = (c: MapCourier, now: number) => isSilentCourier({ status: 'approved', is_available: c.is_available }, c.seen_at, now);

/** `start`: the courier to open on, instead of everything. */
export function LiveMap({ couriers, orders, now, start }: { couriers: MapCourier[]; orders: MapOrder[]; now: number; start?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const L = useRef<typeof Leaflet | null>(null);
  const map = useRef<Leaflet.Map | null>(null);
  const layer = useRef<Leaflet.LayerGroup | null>(null);
  // The couriers have their own layer: the rest of the map is drawn again on each refresh, they are moved.
  const riders = useRef<Leaflet.LayerGroup | null>(null);
  const marks = useRef(new Map<string, Mark>());
  const fitted = useRef(false);
  const [ready, setReady] = useState(false);
  const full = useFullMap(map);

  useEffect(() => {
    let cancelled = false;
    import('leaflet').then((mod) => {
      if (cancelled || !box.current || map.current) return;
      L.current = mod;
      const m = mod.map(box.current, { zoomControl: true, attributionControl: true }).setView(HOME, 14);
      streets(mod, m);
      layer.current = mod.layerGroup().addTo(m);
      riders.current = mod.layerGroup().addTo(m);
      map.current = m;
      setReady(true);
    });
    const kept = marks.current;
    return () => {
      cancelled = true;
      for (const mark of kept.values()) cancelAnimationFrame(mark.frame);
      kept.clear();
      map.current?.remove();
      map.current = null;
    };
  }, []);

  useEffect(() => {
    const mod = L.current;
    const m = map.current;
    const g = layer.current;
    if (!ready || !mod || !m || !g) return;
    g.clearLayers();
    const roads = new Map<string, { line: Leaflet.Polyline; drop: Leaflet.LatLng }>();
    const points: [number, number][] = [];
    const byId = new Map(couriers.map((c) => [c.courier_id, c]));

    for (const o of orders) {
      const shop: [number, number] = [o.shop_lat, o.shop_lng];
      const drop: [number, number] = [o.dropoff_lat, o.dropoff_lng];
      points.push(shop, drop);
      const courier = o.courier_id ? byId.get(o.courier_id) : undefined;
      if (courier && hasPoint(courier)) {
        // From where the mark is now, so that the line and the motorcycle leave together.
        const from = marks.current.get(courier.courier_id)?.marker.getLatLng() ?? mod.latLng(courier.lat!, courier.lng!);
        const line = mod.polyline([from, drop], { color: '#0A5677', weight: 3, opacity: 0.8 }).addTo(g);
        roads.set(courier.courier_id, { line, drop: mod.latLng(drop) });
      } else {
        mod.polyline([shop, drop], { color: '#9A5B00', weight: 2, dashArray: '6 6', opacity: 0.9 }).addTo(g);
      }
      mod
        .marker(shop, { icon: mod.divIcon({ className: 'pin-wrap', iconSize: [0, 0], html: `<span class="pin pin-shop">${esc(o.shop_name)}</span>` }) })
        .bindTooltip(esc(o.shop_name))
        .addTo(g);
      mod
        .marker(drop, { icon: mod.divIcon({ className: 'pin-wrap', iconSize: [0, 0], html: `<span class="pin-dot pin-dot-${o.status}"></span>` }) })
        .bindTooltip(`${esc(ORDER_STATUS_AR[o.status])}: ${esc(o.dropoff_address)}`)
        .addTo(g);
    }

    const seen = new Set<string>();
    for (const c of couriers) {
      if (!hasPoint(c) || !riders.current) continue;
      seen.add(c.courier_id);
      const stale = !c.seen_at || now - Date.parse(c.seen_at) > STALE_MS;
      const kind = kindOf(c);
      const at = mod.latLng(c.lat!, c.lng!);
      points.push([at.lat, at.lng]);
      let mark = marks.current.get(c.courier_id);
      const heading = turnTo(mark?.heading, at.lat, at.lng);
      const html =
        `<span class="pin-moto pin-moto-${kind}${stale ? ' pin-stale' : ''}">${RIDER_SVG}</span>` +
        `<span class="pin pin-courier pin-${kind}${stale ? ' pin-stale' : ''}">${esc(firstName(c))}</span>`;
      const icon = () => mod.divIcon({ className: 'pin-wrap', iconSize: [0, 0], html });
      const tip = `${esc(c.full_name || 'طيار')} · ${KIND_AR[kind]}${c.seen_at ? ` · ${esc(minutesAgoAr(c.seen_at, now))}` : ''}`;
      if (!mark) {
        const marker = mod.marker(at, { zIndexOffset: 1000, icon: icon() }).bindTooltip(tip).addTo(riders.current);
        mark = { marker, html, heading, deg: heading.deg, frame: 0 };
        marks.current.set(c.courier_id, mark);
      } else {
        if (mark.html !== html) mark.marker.setIcon(icon());
        mark.marker.setTooltipContent(tip);
        mark.html = html;
        mark.heading = heading;
      }
      const road = roads.get(c.courier_id);
      mark.road = road?.line;
      glide(mark, at, road?.drop);
    }
    for (const [id, mark] of marks.current) {
      if (seen.has(id)) continue;
      cancelAnimationFrame(mark.frame);
      mark.marker.remove();
      marks.current.delete(id);
    }

    if (!fitted.current && points.length) {
      fitted.current = true;
      const first = start ? byId.get(start) : undefined;
      if (first && hasPoint(first)) m.setView([first.lat!, first.lng!], 16);
      else if (points.length === 1) m.setView(points[0]!, 15);
      else m.fitBounds(mod.latLngBounds(points), { padding: [40, 40], maxZoom: 16 });
    }
  }, [ready, couriers, orders, now, start]);

  function focus(c: MapCourier) {
    if (!hasPoint(c) || !map.current) return;
    map.current.flyTo([c.lat!, c.lng!], 16, { duration: 0.6 });
    marks.current.get(c.courier_id)?.marker.openTooltip();
    box.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function showAll() {
    const mod = L.current;
    if (!mod || !map.current) return;
    const pts: [number, number][] = [
      ...couriers.filter(hasPoint).map((c) => [c.lat!, c.lng!] as [number, number]),
      ...orders.flatMap((o) => [[o.shop_lat, o.shop_lng] as [number, number], [o.dropoff_lat, o.dropoff_lng] as [number, number]]),
    ];
    if (pts.length > 1) map.current.fitBounds(mod.latLngBounds(pts), { padding: [40, 40], maxZoom: 16 });
    else map.current.setView(pts[0] ?? HOME, 14);
  }

  const waiting = orders.filter((o) => o.status === 'requested');
  const groups = useMemo(() => {
    const g: Record<Kind, MapCourier[]> = { busy: [], free: [], off: [] };
    for (const c of couriers) g[kindOf(c)].push(c);
    return g;
  }, [couriers]);

  return (
    <div className="map-layout">
      <div className={full.className}>
        <div ref={box} className="map-canvas" role="region" aria-label="خريطة الطيارين والأوردرات" />
        <div className="map-tools">
          <FullMapButton full={full} />
          <button type="button" className="btn btn-quiet btn-sm" onClick={showAll}>
            <Crosshair aria-hidden="true" size={16} />
            اعرض الكل
          </button>
        </div>
        <ul className="map-key" aria-label="مفتاح الخريطة">
          <li><span className="key key-free" />طيار متاح</li>
          <li><span className="key key-busy" />طيار في أوردر</li>
          <li><span className="key key-off" />مش متاح</li>
          <li><span className="key key-shop" />محل</li>
          <li><span className="key key-drop" />مكان العميل</li>
        </ul>
      </div>

      <aside className="map-side">
        <section className="panel" aria-labelledby="waiting-h">
          <h2 id="waiting-h">
            مستنية طيار <span className="count">{waiting.length}</span>
          </h2>
          {waiting.length === 0 ? (
            <p className="muted">كل الأوردرات اتقبلت.</p>
          ) : (
            <ul className="items">
              {waiting.map((o) => (
                <li key={o.order_id} className="item">
                  <div className="item-main">
                    <strong>{o.shop_name}</strong>
                    <span className="muted">{minutesAgoAr(o.requested_at, now)}</span>
                  </div>
                  <div className="item-meta">
                    <span>{o.dropoff_address}</span>
                  </div>
                  <AssignForm orderId={o.order_id} options={nearest(couriers, o)} />
                </li>
              ))}
            </ul>
          )}
        </section>

        {(['busy', 'free', 'off'] as const).map((k) =>
          groups[k].length ? (
            <section key={k} className="panel" aria-labelledby={`c-${k}`}>
              <h2 id={`c-${k}`}>
                {KIND_AR[k]} <span className="count">{groups[k].length}</span>
              </h2>
              <ul className="items">
                {groups[k].map((c) => {
                  const stale = !c.seen_at || now - Date.parse(c.seen_at) > STALE_MS;
                  return (
                    <li key={c.courier_id} className="item">
                      <div className="item-main">
                        {hasPoint(c) ? (
                          <button type="button" className="link-button" onClick={() => focus(c)}>
                            {c.full_name || 'من غير اسم'}
                          </button>
                        ) : (
                          <strong>{c.full_name || 'من غير اسم'}</strong>
                        )}
                        {isSilent(c, now) && <Badge tone="bad">مكانه مش واصل</Badge>}
                        {!c.has_day_pass && <Badge tone="warn">ما دفعش النهارده</Badge>}
                      </div>
                      <div className="item-meta">
                        <Phone value={c.phone} />
                        <span className={stale ? 'muted seen-stale' : 'muted'}>
                          {c.seen_at ? `آخر موقع ${minutesAgoAr(c.seen_at, now)}` : 'مبعتش موقع لسه'}
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : null,
        )}
        {couriers.length === 0 && <p className="panel muted">مفيش طيارين مفعّلين لسه.</p>}
      </aside>
    </div>
  );
}

/** Couriers for a waiting order: free ones nearest to the shop first, then busy, then off shift. */
function nearest(couriers: MapCourier[], o: MapOrder): CourierOption[] {
  const order: Record<Kind, number> = { free: 0, busy: 1, off: 2 };
  return couriers
    .map((c) => ({
      c,
      d: hasPoint(c) ? distanceMeters({ lat: c.lat!, lng: c.lng! }, { lat: o.shop_lat, lng: o.shop_lng }) : null,
    }))
    .sort((a, b) => order[kindOf(a.c)] - order[kindOf(b.c)] || (a.d ?? Infinity) - (b.d ?? Infinity))
    .map(({ c, d }) => ({
      id: c.courier_id,
      offShift: kindOf(c) === 'off',
      label: c.full_name || `طيار ${c.plate_number}`,
      hint: [KIND_AR[kindOf(c)], d != null ? `على بعد ${formatDistanceAr(d)}` : null, c.has_day_pass ? null : 'ما دفعش']
        .filter(Boolean)
        .join('، '),
    }));
}
