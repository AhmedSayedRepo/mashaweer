import { describe, expect, it } from 'vitest';
import { type Place, indexPlaces } from './places';
import { placeInAddress, readReceipt } from './receipt-text';

describe('readReceipt', () => {
  it('takes the address with its floor and landmark, and stops at the items', () => {
    expect(
      readReceipt(
        'مخبز السنابل\nفاتورة رقم 1602\nالعنوان: 228 شارع أحمد عرابي - الدقي\nالدور 9 شقة 15 خلف بنك مصر\nبنادول اكسترا 30\nخدمة التوصيل 29\nالإجمالي 232',
      ),
    ).toEqual({
      address: '228 شارع أحمد عرابي - الدقي، الدور 9 شقة 15 خلف بنك مصر',
      phone: '',
      name: '',
    });
  });
  it('reads English labels, and leaves out the empty ones', () => {
    const text =
      '# ابو انيس السورى\nCall Center\nCash\n444\nDate : 20/10/2021 Time In : 03:22:41\nPhone : 01012345678 Time Out : 03:22:00\nGuestNo : 1\nName : منى\nAddress : ش ١٩ خلف البنك الاهلي القطري 716\nLocation : النافورة\nFlat : Floor :\nSign\n<table>\n<thead>\n<tr><th>Total</th><th>Price</th></tr>\n</thead></table>';
    expect(readReceipt(text)).toEqual({
      address: 'ش ١٩ خلف البنك الاهلي القطري 716، النافورة',
      phone: '+201012345678',
      name: 'منى',
    });
  });
  it('joins an address that is split under its label', () => {
    const text =
      'التليفون\nالموبايل 01234567890\nالعميل أحمد سمير\nالعنوان 0\n\nالشارع .شارع مكه\nالمنطقة .حدائق الأهرام\nالطابق .0 الشقة .\nعلامة مميزة\n1671638455259';
    expect(readReceipt(text)).toEqual({
      address: 'الشارع .شارع مكه، حدائق الأهرام',
      phone: '+201234567890',
      name: 'أحمد سمير',
    });
  });
  it("doesn't take the shop's own address and number", () => {
    expect(
      readReceipt(
        'محلات اولاد الحاج رجب\nعمارة 1 بجوار وزارة التعليم\n01091491426\nالعميل: نقدي\nكرنب 16.00\nت: 01012345678',
      ),
    ).toMatchObject({ address: '', name: '' });
    expect(readReceipt('')).toEqual({ address: '', phone: '', name: '' });
  });
});

describe('placeInAddress', () => {
  const at = (name: string, lat: number, kind: Place['kind'] = 'street'): Place => ({
    name,
    address: '',
    kind,
    lat,
    lng: 31.085,
  });
  const index = indexPlaces([
    at('شارع أحمد عرابي', 29.99),
    at('شارع 9', 29.98),
    at('شارع 19', 29.98),
    at('بنك مصر', 29.977, 'place'),
  ]);
  const near = { lat: 29.976, lng: 31.085 };
  it('finds the street among the other words', () => {
    expect(placeInAddress(index, '228 شارع أحمد عرابي خلف بنك مصر، الدور 9', near)?.name).toBe(
      'شارع أحمد عرابي',
    );
    expect(placeInAddress(index, 'عمارة 12 ش ٩', near)?.name).toBe('شارع 9');
  });
  it('says nothing when it knows no street', () => {
    expect(placeInAddress(index, 'خلف بنك مصر، الدور 3', near)).toBeNull();
    expect(placeInAddress(index, 'شارع لا يعرفه أحد', near)).toBeNull();
  });
});
