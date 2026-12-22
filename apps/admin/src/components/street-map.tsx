'use client';

import { MAP_HOME, MAP_TILES } from '@mashaweer/shared';
import type * as Leaflet from 'leaflet';
import { Maximize2, Minimize2 } from 'lucide-react';
import { useEffect, useState, type RefObject } from 'react';

export const HOME: [number, number] = [MAP_HOME.lat, MAP_HOME.lng];

/** Puts the street map under a Leaflet map. */
export function streets(mod: typeof Leaflet, map: Leaflet.Map) {
  mod.tileLayer(MAP_TILES.url, MAP_TILES.options).addTo(map);
}

/** Lets a map's frame cover the whole window. By CSS, as iPhones have no real full screen for a page. */
export function useFullMap(map: RefObject<Leaflet.Map | null>) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    map.current?.invalidateSize();
    if (!on) return;
    const close = (e: KeyboardEvent) => e.key === 'Escape' && setOn(false);
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [on, map]);
  return { on, toggle: () => setOn((v) => !v), className: on ? 'map-frame map-frame-full' : 'map-frame' };
}

export function FullMapButton({ full }: { full: ReturnType<typeof useFullMap> }) {
  const Icon = full.on ? Minimize2 : Maximize2;
  return (
    <button type="button" className="btn btn-quiet btn-sm" aria-pressed={full.on} onClick={full.toggle}>
      <Icon aria-hidden="true" size={16} />
      {full.on ? 'صغّر الخريطة' : 'الشاشة كلها'}
    </button>
  );
}
