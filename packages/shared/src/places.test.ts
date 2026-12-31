import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { type Place, type PlaceRow, addressWords, applyPlace, indexPlaces, hasBlocks, locateAddress, nearestPlace, placesFromRows, suggestPlaces } from './places';

const near = { lat: 29.976, lng: 31.085 };
const P = (name: string, kind: Place['kind'], address = '', dLat = 0): Place => ({ name, address, kind, lat: 29.976 + dLat, lng: 31.085 });
const index = indexPlaces([
  P('شارع 9', 'street', '', 0.02),
  P('شارع 9', 'street', '', 0.001),
  P('شارع 19', 'street'),
  P('شارع جاردينيا', 'street'),
  P('شارع عبد الصبور شاهين', 'street'),
  P('عيادة اليوسف', 'place', '186 ج شارع جاردينيا'),
  P('صيدلية شارع 9', 'place'),
  P('حدائق الأهرام', 'area'),
  P('', 'saved', 'شارع مكه، عمارة 4'),
]);
const names = (q: string) => suggestPlaces(index, q, near).map((p) => p.name || p.address);

describe('addressWords', () => {
  it('reads the same address however it is typed', () => {
    expect(addressWords('ش ١٧٢ج')).toEqual(['شارع', '172', 'ج']);
    expect(addressWords('شَارع عبد الله')).toEqual(addressWords('شارع عبدالله'));
    expect(addressWords('حدائق الأهرام')).toEqual(addressWords('حدايق الاهرام'));
    expect(addressWords('البوابة الأولى')).toEqual(addressWords('البوابه الاولي'));
  });
});

describe('suggestPlaces', () => {
  it('finds a numbered street, the nearest first, and not 19', () => {
    expect(names('شارع ٩')).toEqual(['شارع 9', 'شارع 9', 'صيدلية شارع 9', ]);
    expect(suggestPlaces(index, 'ش 9', near)[0]!.meters).toBeLessThan(200);
  });
  it('matches the start of a word, with or without ال', () => {
    expect(names('جاردي')[0]).toBe('شارع جاردينيا');
    expect(names('اهرام')).toEqual(['حدائق الأهرام']);
    expect(names('عبدالصبور')).toEqual(['شارع عبد الصبور شاهين']);
  });
  it('finds a building by the number of a place in it', () => {
    expect(names('186ج')).toEqual(['عيادة اليوسف']);
    expect(names('شارع جاردينيا ١٨٦')).toEqual(['عيادة اليوسف']);
  });
  it('puts the addresses the shop went to before first', () => {
    expect(names('مكه')).toEqual(['شارع مكه، عمارة 4']);
  });
  it('looks only at the part being typed, and not inside the building', () => {
    expect(names('شارع 9، عمارة 12')).toEqual([]);
    expect(names('شارع 9، ')).toEqual([]);
    expect(names('شارع')).toEqual([]);
    expect(names('الدور 9 شارع')).toEqual([]);
    expect(names('حدائق الأهرام، جاردينيا')[0]).toBe('شارع جاردينيا');
  });
});

describe('nearestPlace', () => {
  const at = (kind: Place['kind'], name: string, north: number) => ({ ...P(name, kind), lat: near.lat + north / 111_195, lng: near.lng });
  it('takes the nearest street or place, and never an area', () => {
    const list = [at('street', 'شارع مكه', 90), at('place', 'دانكن', 40), at('area', 'المنطقة ج', 5)];
    expect(nearestPlace(list, near)?.name).toBe('دانكن');
  });
  it('says nothing when all are far', () => {
    expect(nearestPlace([at('street', 'شارع مكه', 200)], near)).toBeNull();
    expect(nearestPlace([], near)).toBeNull();
  });
});

describe('applyPlace', () => {
  it('leaves room for the building after a street', () => {
    expect(applyPlace('حدائق الأهرام، جارد', P('شارع جاردينيا', 'street'))).toBe('حدائق الأهرام، شارع جاردينيا، ');
  });
  it('names the place to stop next to', () => {
    expect(applyPlace('186', P('عيادة اليوسف', 'place', '186 ج شارع جاردينيا'))).toBe('186 ج شارع جاردينيا، جنب عيادة اليوسف');
    expect(applyPlace('دان', P('دانكن', 'place'))).toBe('جنب دانكن');
  });
  it('takes a saved address whole', () => {
    expect(applyPlace('مك', P('', 'saved', 'شارع مكه، عمارة 4'))).toBe('شارع مكه، عمارة 4');
  });
});

describe('the list in the shop app', () => {
  const { places } = JSON.parse(readFileSync(new URL('../../../packages/mobile/assets/places.json', import.meta.url), 'utf8')) as { places: PlaceRow[] };
  const real = indexPlaces(placesFromRows(places));
  it('has the streets of Hadayek El Ahram', () => {
    for (const q of ['شارع 9', 'جاردينيا', 'شارع الجيش', 'مينا']) expect(suggestPlaces(real, q, near).length, q).toBeGreaterThan(0);
  });
  it('is quick enough for every letter', () => {
    const start = performance.now();
    for (let i = 0; i < 20; i++) suggestPlaces(real, 'شارع جاردينيا 172', near);
    expect((performance.now() - start) / 20).toBeLessThan(30);
  });
});

describe('locateAddress', () => {
  const at = (name: string, lat: number, address = '', kind: Place['kind'] = address ? 'place' : 'street'): Place => ({ name, address, kind, lat, lng: 31.085 });
  const here = indexPlaces([
    at('شارع أحمد عرابي', 29.99),
    at('شارع 9', 29.98),
    at('شارع 9', 29.95),
    at('شارع 19', 29.98),
    at('شارع الملك فيصل', 29.985),
    at('شارع محمد نجيب', 29.985),
    at('كافيه', 29.981, '77 ش الملك فيصل'),
    at('صيدلية', 29.971, '170 ج البوابة الأولى'),
    at('مخبز', 29.9712, '٣٠٠ ح'),
    at('مكتبة', 29.97, '٣٠٣ ح'),
    at('مطعم', 29.96, '305 ح'),
    at('بنك مصر', 29.977, '', 'place'),
    at('', 29.9751, 'شارع مكه، عمارة 4', 'saved'),
  ]);
  const find = (address: string) => locateAddress(here, address, near);

  it('finds the street among the other words, the nearest of its name', () => {
    expect(find('228 شارع أحمد عرابي خلف بنك مصر، الدور 9')).toMatchObject({ name: 'شارع أحمد عرابي', rough: true });
    expect(find('عمارة 12 ش ٩')).toMatchObject({ lat: 29.98 });
    expect(find('12 احمد عرابى')).toMatchObject({ name: 'شارع أحمد عرابي' });
  });
  it('goes nearer to the door when a place has the number', () => {
    expect(find('77 شارع الملك فيصل، الدور 3')).toMatchObject({ lat: 29.981, name: '77 شارع الملك فيصل', rough: true });
    expect(find('5 شارع الملك فيصل')).toMatchObject({ lat: 29.985 });
    expect(find('172ج حدائق الأهرام')).toMatchObject({ lat: 29.971, name: '172 ج' });
    // Two of the three neighbours are together.
    expect(find('ح ٣٠٢ الدور 2')).toMatchObject({ lat: 29.97 });
  });
  it('takes the block from the district when the building has no letter of its own', () => {
    expect(find('172، الحي ج، الدور 3')).toMatchObject({ lat: 29.971, name: '172 ج' });
    expect(find('عمارة 302، المنطقة ح')).toMatchObject({ lat: 29.97 });
    expect(find('الدور 2، الحي ج')).toBeNull();
  });
  it('goes beside the closest numbers of the block when none is that near', () => {
    expect(find('330 ح، الدور 2 شقه 3')).toMatchObject({ lat: 29.97, name: '303 ح', rough: true });
    expect(find('130 ج')).toMatchObject({ lat: 29.971, name: '170 ج' });
    expect(find('عمارة 260، الحي ح')).toMatchObject({ rough: true });
    // A letter we know no building of, a number that is too far, and no number at all.
    expect(find('330 و')).toBeNull();
    expect(find('90 ج')).toBeNull();
    expect(find('الحي ح')).toBeNull();
    // A street we know says more than a far number.
    expect(find('330 ح شارع أحمد عرابي')).toMatchObject({ name: 'شارع أحمد عرابي' });
  });
  it('leaves the floor and the flat out of where it is', () => {
    expect(find('الدور 2، 170 ج')).toMatchObject({ name: '170 ج' });
    expect(find('الدور 3، الحي ج')).toBeNull();
    expect(find('الطابق 3 ح، شقة 5 ج')).toBeNull();
    expect(find('الدور 2، 172، الحي ج')).toMatchObject({ name: '172 ج' });
  });
  it('knows where buildings are named by number and letter', () => {
    const doors = indexPlaces([1, 2, 3, 4, 5].map((n) => at(`محل ${n}`, 29.98, `${n} أ`)));
    expect(hasBlocks(doors, near)).toBe(true);
    expect(hasBlocks(doors, { lat: 30.2, lng: 31.3 })).toBe(false);
    expect(hasBlocks(here.slice(0, 7), near)).toBe(false);
  });
  it('knows the exact door of an address delivered to before', () => {
    expect(find('ش مكة عمارة ٤')).toEqual({ lat: 29.9751, lng: 31.085, name: '', rough: false });
  });
  it('says nothing when it is not sure', () => {
    for (const address of ['', 'خلف بنك مصر، الدور 3', 'شارع لا يعرفه أحد', 'شارع أحمد', 'شارع محمد', 'الدور 170 ج', '400 ج']) expect(find(address)).toBeNull();
  });
});
