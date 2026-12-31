import { type PlaceIndex, type PlaceRow, indexPlaces, placesFromRows } from '@mashaweer/shared';

let known: PlaceIndex | null = null;

/** The streets and public places that ship with the apps (scripts/places.py), if they were read already. */
export const knownPlaces = () => known;

/** Read only when they are needed: an app doesn't need them to start. */
export async function loadPlaces(): Promise<PlaceIndex> {
  if (!known) {
    const m = await import('../assets/places.json');
    const { places } = (m.default ?? m) as unknown as { places: PlaceRow[] };
    known = indexPlaces(placesFromRows(places));
  }
  return known;
}
