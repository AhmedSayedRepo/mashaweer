import { type Place, type PlaceIndex, type PlaceRow, indexPlaces, placesFromRows } from '@mashaweer/shared';
import { logError } from '@mashaweer/mobile';
import { useEffect, useMemo, useState } from 'react';
import type { Customer } from './customers';

let known: PlaceIndex | null = null;

/** Streets and public places that ship with the app (scripts/places.py), and the addresses this shop delivered to. */
export function usePlaces(customers: Customer[] | null): PlaceIndex {
  const [list, setList] = useState(known);
  useEffect(() => {
    if (known) return;
    let live = true;
    // Read only when an order is written: the app doesn't need it to start.
    import('../../assets/places.json').then(
      (m) => {
        const { places } = (m.default ?? m) as unknown as { places: PlaceRow[] };
        known = indexPlaces(placesFromRows(places));
        if (live) setList(known);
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
