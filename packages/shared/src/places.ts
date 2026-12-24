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
const INSIDE = new Set(['الدور', 'دور', 'الطابق', 'طابق', 'شقه', 'الشقه']);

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

/** A door of a block, as in Hadayek El Ahram: 172 ج. */
type BlockDoor = { number: number; block: string };
type Indexed = Place & { nameWords: string[]; words: string[]; door: BlockDoor | null };
export type PlaceIndex = Indexed[];

export function indexPlaces(places: Place[]): PlaceIndex {
  return places.map((p) => {
    const nameWords = addressWords(p.name);
    const rest = p.address ? addressWords(p.address) : [];
    return { ...p, nameWords, words: [...nameWords, ...rest], door: p.kind === 'place' ? blockDoor(rest) : null };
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

/** Where an address is, as far as its words tell. `rough`: somewhere on that street, or beside that door, for a person to correct. */
export type Located = { lat: number; lng: number; name: string; rough: boolean };

/** The words without the floor and the flat: "الدور 3 ب شقه 5" says nothing about where the building is. */
function outside(words: string[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < words.length; i++) {
    if (!INSIDE.has(words[i]!)) out.push(words[i]!);
    else if (/^\d+$/.test(words[i + 1] ?? '')) i += /^\p{L}$/u.test(words[i + 2] ?? '') ? 2 : 1;
  }
  return out;
}

/** "172 ج" or "ج 172". The "3 ش" of a street is not one: addressWords made it a word. */
function blockDoor(all: string[]): BlockDoor | null {
  const words = outside(all);
  for (let i = 0; i + 1 < words.length; i++) {
    const [number, block] = /^\d/.test(words[i]!) ? [words[i]!, words[i + 1]!] : [words[i + 1]!, words[i]!];
    if (/^\d{1,4}$/.test(number) && /^\p{L}$/u.test(block)) return { number: Number(number), block };
  }
  return null;
}

const DISTRICT = new Set(['حي', 'الحي', 'منطقه', 'المنطقه']);

/** "172، الحي ج": the block is written as the district, and the building has only its number. */
function districtDoor(all: string[]): BlockDoor | null {
  const words = outside(all);
  const at = words.findIndex((w, i) => DISTRICT.has(w) && /^\p{L}$/u.test(words[i + 1] ?? ''));
  const number = words[words[0] === 'عماره' ? 1 : 0] ?? '';
  return at > 0 && /^\d{1,4}$/.test(number) ? { number: Number(number), block: words[at + 1]! } : null;
}

/** Whether buildings around a point are named by number and letter, as in Hadayek El Ahram. */
export function hasBlocks(index: PlaceIndex, near: { lat: number; lng: number }): boolean {
  return index.filter((p) => p.door && distanceMeters(near, p) < 1000).length >= 5;
}

/** Where most of the places are, when more than half of them are around one spot. */
function commonSpot(found: Place[]): Place | null {
  let best: Place | null = null;
  let most = found.length / 2;
  for (const p of found) {
    const around = found.filter((q) => distanceMeters(p, q) < 300).length;
    if (around > most) [best, most] = [p, around];
  }
  return best;
}

/**
 * The point of a whole address: a door the shop delivered to, a door near one that a place in the
 * list has, its street, or else beside the closest numbers of its block. Whole names only, since nobody
 * chose it from a list. Null when it names nothing we know.
 */
export function locateAddress(index: PlaceIndex, address: string, near: { lat: number; lng: number }): Located | null {
  const words = addressWords(address);
  if (!words.length) return null;
  const whole = words.join(' ');
  const saved = index.find((p) => p.kind === 'saved' && p.words.join(' ') === whole);
  if (saved) return { lat: saved.lat, lng: saved.lng, name: '', rough: false };

  const at = (p: Place, name: string): Located => ({ lat: p.lat, lng: p.lng, name, rough: true });
  // The doors of a block follow each other: ten doors away is usually still around the corner.
  const door = blockDoor(words) ?? districtDoor(words);
  const doors = door ? index.filter((p) => p.door?.block === door.block && Math.abs(p.door.number - door.number) <= 10 && distanceMeters(near, p) < 5000) : [];
  doors.sort((a, b) => Math.abs(a.door!.number - door!.number) - Math.abs(b.door!.number - door!.number));
  const beside = commonSpot(doors);
  if (beside) return at(beside, `${door!.number} ${door!.block}`);

  for (const part of address.split(/[،,\n–]| - /)) {
    const typed = addressWords(part);
    // "12 جاردينيا": with no "شارع" the name has to come first, and be a word.
    const named = typed.indexOf('شارع');
    const street = named >= 0 ? named : typed.findIndex((w) => !/^\d+$/.test(w)) - 1;
    // "228 شارع احمد عرابي خلف البنك": as many words of the name as the list knows.
    for (let n = Math.min(5, typed.length - street - 1); n > 0; n--) {
      const name = typed.slice(street + 1, street + 1 + n).map(bare).join(' ');
      if (named < 0 && !/^\p{L}{4}/u.test(name)) continue;
      const same = index.filter((p) => p.kind === 'street' && p.nameWords.filter((w) => w !== 'شارع').map(bare).join(' ') === name);
      if (!same.length) continue;
      const nearest = same.reduce((a, b) => (distanceMeters(near, a) <= distanceMeters(near, b) ? a : b));
      // A place on this street that has the same number is nearer to the door than its middle.
      const number = typed.slice(0, named >= 0 ? street : street + 1).filter((w) => /^\d+$/.test(w)).at(-1) ?? '';
      const numbered = number && commonSpot(index.filter((p) => p.kind === 'place' && distanceMeters(p, nearest) < 2000 && onStreet(p, number, name)));
      return numbered ? at(numbered, `${number} ${nearest.name}`) : at(nearest, nearest.name);
    }
  }
  return door ? roughlyBeside(index, door, near) : null;
}

/** Further off than this in numbers, a building says nothing: the number may well be misread. */
const FAR = 50;

/**
 * No building that near in numbers and no street we know: beside one of the closest numbers of the
 * same block. Numbers only roughly follow the ground, so of those the one in the middle of the others.
 */
function roughlyBeside(index: PlaceIndex, door: BlockDoor, near: { lat: number; lng: number }): Located | null {
  const off = (p: Indexed) => Math.abs(p.door!.number - door.number);
  const closest = index
    .filter((p) => p.door?.block === door.block && off(p) <= FAR && distanceMeters(near, p) < 5000)
    .sort((a, b) => off(a) - off(b))
    .slice(0, 5);
  if (!closest.length) return null;
  const apart = (p: Indexed) => closest.reduce((sum, q) => sum + distanceMeters(p, q), 0);
  const middle = closest.reduce((a, b) => (apart(b) < apart(a) ? b : a));
  return { lat: middle.lat, lng: middle.lng, name: `${middle.door!.number} ${door.block}`, rough: true };
}

/** "77 ش الملك فيصل" is number 77 of "ملك فيصل". */
function onStreet(p: Place, number: string, name: string): boolean {
  const words = addressWords(p.address);
  const street = words.indexOf('شارع');
  return street > 0 && words[street - 1] === number && words.slice(street + 1).map(bare).join(' ').startsWith(name);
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
