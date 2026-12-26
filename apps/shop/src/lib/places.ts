import { type Place, type PlaceIndex, type PlaceRow, indexPlaces, nearestPlace, placesFromRows, tr } from '@mashaweer/shared';
import { logError } from '@mashaweer/mobile';
import { useEffect, useMemo, useState } from 'react';
import type { Customer } from './customers';

let known: PlaceIndex | null = null;

async function loadPlaces(): Promise<PlaceIndex> {
  if (!known) {
    const m = await import('../../assets/places.json');
    const { places } = (m.default ?? m) as unknown as { places: PlaceRow[] };
    known = indexPlaces(placesFromRows(places));
  }
  return known;
}

/** Where a point is, in words, from the list that ships with the app: "قريب من شارع مكه". Empty when nothing is near. */
export async function describePoint(at: { lat: number; lng: number }): Promise<string> {
  try {
    const place = nearestPlace(await loadPlaces(), at);
    return place ? tr('قريب من {0}', place.name) : '';
  } catch (e) {
    logError('error.load_places', e, undefined, 'warn');
    return '';
  }
}

/** Streets and public places that ship with the app (scripts/places.py), and the addresses this shop delivered to. */
export function usePlaces(customers: Customer[] | null): PlaceIndex {
  const [list, setList] = useState(known);
  useEffect(() => {
    if (known) return;
    let live = true;
    // Read only when an order is written: the app doesn't need it to start.
    loadPlaces().then(
      (all) => {
        if (live) setList(all);
      },
      (e) => logError('error.load_places', e, undefined, 'warn'),
    );
    return () => {
      live = false;
    };
  }, []);
  const saved = useMemo(() => {
    const byAddress = new Map<string, Place>();
    for (const c of customers ?? []) {
      if (c.address && c.lat != null && c.lng != null && !byAddress.has(c.address)) byAddress.set(c.address, { name: '', address: c.address, kind: 'saved', lat: c.lat, lng: c.lng });
    }
    return indexPlaces([...byAddress.values()]);
  }, [customers]);
  return useMemo(() => [...saved, ...(list ?? [])], [saved, list]);
}
