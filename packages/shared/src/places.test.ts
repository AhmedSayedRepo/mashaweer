import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { type Place, type PlaceRow, addressWords, applyPlace, indexPlaces, nearestPlace, placesFromRows, suggestPlaces } from './places';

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
  const { places } = JSON.parse(readFileSync(new URL('../../../apps/shop/assets/places.json', import.meta.url), 'utf8')) as { places: PlaceRow[] };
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
