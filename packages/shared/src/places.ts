import { distanceMeters } from './orders';
import { toWesternDigits } from './phone';

/** A street, an area or a public place near the shops: [name, address as its owner wrote it, kind, latitude, longitude]. */
export type PlaceRow = [name: string, address: string, kind: number, lat: number, lng: number];

/** `saved` is an address that the shop itself delivered to before. */
export type PlaceKind = 'street' | 'area' | 'place' | 'saved';
export type Place = { name: string; address: string; kind: PlaceKind; lat: number; lng: number };
export type PlaceMatch = Place & { meters: number };

const KINDS: PlaceKind[] = ['street', 'area', 'place'];

/** Words that say nothing about where: "عمارة 12، الدور 3" is not a search. */
const NOISE = new Set(['شارع', 'عماره', 'عمارات', 'مبني', 'برج', 'فيلا', 'الدور', 'دور', 'شقه', 'رقم', 'جنب', 'بجوار', 'امام', 'قدام', 'خلف', 'ورا', 'عند', 'في', 'من', 'street', 'st']);
const INSIDE = new Set(['الدور', 'دور', 'شقه']);

/** The words of an address, the same however they are typed: ٩ and 9, أ and ا, ة and ه, ش and شارع, 172ج and 172 ج. */
export function addressWords(text: string): string[] {
  return toWesternDigits(text)
    .toLowerCase()
    .replace(/[\u064B-\u0652\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/[ىئ]/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ة/g, 'ه')
    .replace(/(\d)(?=[^\d\s])/g, '$1 ')
    .replace(/([^\d\s])(?=\d)/g, '$1 ')
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .map((w, i, all) => (w === 'ش' && all.length > 1 ? 'شارع' : w))
    .join(' ')
    .replace(/(^| )عبد (?=\S)/g, '$1عبد')
    .split(' ')
    .filter(Boolean);
}

const bare = (w: string) => (w.length > 4 && w.startsWith('ال') ? w.slice(2) : w);
/** Numbers and block letters must be the same; other words match from their start, with or without "ال". */
const fits = (word: string, typed: string) => (/^\d+$/.test(typed) || typed.length === 1 ? word === typed : bare(word).startsWith(bare(typed)) || word.startsWith(typed));

type Indexed = Place & { nameWords: string[]; words: string[] };
export type PlaceIndex = Indexed[];

export function indexPlaces(places: Place[]): PlaceIndex {
  return places.map((p) => {
    const nameWords = addressWords(p.name);
    return { ...p, nameWords, words: p.address ? [...nameWords, ...addressWords(p.address)] : nameWords };
  });
}

export const placesFromRows = (rows: PlaceRow[]): Place[] => rows.map(([name, address, kind, lat, lng]) => ({ name, address, kind: KINDS[kind] ?? 'place', lat, lng }));

/** The part being typed now: what follows the last comma or line. */
const lastPart = (text: string) => /[^،,\n]*$/.exec(text)![0];

/** Places for the part of the address being typed, best first; of equals, the nearest to the shop. */
export function suggestPlaces(index: PlaceIndex, text: string, near: { lat: number; lng: number }, limit = 5): PlaceMatch[] {
  const typed = addressWords(lastPart(text));
  if (typed.some((w) => INSIDE.has(w))) return [];
  const wanted = typed.filter((w) => !NOISE.has(w));
  const street = typed.includes('شارع');
  const hasWord = wanted.some((w) => w.length >= 3 && !/^\d+$/.test(w));
  const hasDoor = wanted.some((w) => /^\d+$/.test(w)) && wanted.some((w) => /^\p{L}$/u.test(w));
  const hasNumber = street && wanted.some((w) => /^\d+$/.test(w));
  if (!hasWord && !hasDoor && !hasNumber) return [];

  const found: { place: Indexed; rank: number; meters: number }[] = [];
  for (const place of index) {
    if (!wanted.every((t) => place.words.some((w) => fits(w, t)))) continue;
    const inName = wanted.every((t) => place.nameWords.some((w) => fits(w, t)));
    // "شارع 9" is a street before it is a shop on it.
    const rank = place.kind === 'saved' ? 0 : !inName ? 3 : place.kind === 'place' ? 2 : 1;
    found.push({ place, rank, meters: distanceMeters(near, place) });
  }
  found.sort((a, b) => a.rank - b.rank || a.meters - b.meters);
  return found.slice(0, limit).map(({ place: { name, address, kind, lat, lng }, meters }) => ({ name, address, kind, lat, lng, meters }));
}

/** The nearest street or place to a point, or null when none is close enough to say where it is. */
export function nearestPlace(places: Place[], at: { lat: number; lng: number }, within = 150): Place | null {
  let best: Place | null = null;
  let least = within;
  for (const p of places) {
    // An area is too big to be "near".
    if (p.kind === 'area') continue;
    const meters = distanceMeters(at, p);
    if (meters <= least) [best, least] = [p, meters];
  }
  return best;
}

/** The address once a suggestion is chosen. After a street or an area the shop goes on with the building. */
export function applyPlace(text: string, p: Place): string {
  const before = text.slice(0, text.length - lastPart(text).length).trimEnd();
  const start = before ? `${before} ` : '';
  if (p.kind === 'saved') return p.address;
  if (p.kind === 'place') return `${start}${p.address ? `${p.address}، ` : ''}جنب ${p.name}`;
  return `${start}${p.name}، `;
}
