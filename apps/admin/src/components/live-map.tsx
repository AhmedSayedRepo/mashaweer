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
  const markers = useRef(new Map<string, Leaflet.Marker>());
  const fitted = useRef(false);
  // Which way each courier's motorcycle faces: kept, because the marks are drawn again each time.
  const turns = useRef(new Map<string, Heading>());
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
    const m = map.current;
    const g = layer.current;
    if (!ready || !mod || !m || !g) return;
    g.clearLayers();
    markers.current.clear();
    const points: [number, number][] = [];
    const byId = new Map(couriers.map((c) => [c.courier_id, c]));

    for (const o of orders) {
      const shop: [number, number] = [o.shop_lat, o.shop_lng];
      const drop: [number, number] = [o.dropoff_lat, o.dropoff_lng];
      points.push(shop, drop);
      const courier = o.courier_id ? byId.get(o.courier_id) : undefined;
      if (courier && hasPoint(courier)) {
        mod.polyline([[courier.lat!, courier.lng!], drop], { color: '#0A5677', weight: 3, opacity: 0.8 }).addTo(g);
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

    for (const c of couriers) {
      if (!hasPoint(c)) continue;
      const stale = !c.seen_at || now - Date.parse(c.seen_at) > STALE_MS;
      const kind = kindOf(c);
      const at: [number, number] = [c.lat!, c.lng!];
      points.push(at);
      const turn = turnTo(turns.current.get(c.courier_id), c.lat!, c.lng!);
      turns.current.set(c.courier_id, turn);
      const mk = mod
        .marker(at, {
          zIndexOffset: 1000,
          icon: mod.divIcon({
            className: 'pin-wrap',
            iconSize: [0, 0],
            html:
              `<span class="pin-moto pin-moto-${kind}${stale ? ' pin-stale' : ''}" style="transform:rotate(${Math.round(turn.deg)}deg)">${RIDER_SVG}</span>` +
              `<span class="pin pin-courier pin-${kind}${stale ? ' pin-stale' : ''}">${esc(firstName(c))}</span>`,
          }),
        })
        .bindTooltip(`${esc(c.full_name || 'طيار')} · ${KIND_AR[kind]}${c.seen_at ? ` · ${esc(minutesAgoAr(c.seen_at, now))}` : ''}`)
        .addTo(g);
      markers.current.set(c.courier_id, mk);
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
    markers.current.get(c.courier_id)?.openTooltip();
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
