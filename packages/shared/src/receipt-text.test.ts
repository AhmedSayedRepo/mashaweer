import { describe, expect, it } from 'vitest';
import { parseMoney, readReceipt } from './receipt-text';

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
      amount: 232,
    });
  });
  it('reads English labels, and leaves out the empty ones', () => {
    const text =
      '# ابو انيس السورى\nCall Center\nCash\n444\nDate : 20/10/2021 Time In : 03:22:41\nPhone : 01012345678 Time Out : 03:22:00\nGuestNo : 1\nName : منى\nAddress : ش ١٩ خلف البنك الاهلي القطري 716\nLocation : النافورة\nFlat : Floor :\nSign\n<table>\n<thead>\n<tr><th>Total</th><th>Price</th></tr>\n</thead></table>';
    expect(readReceipt(text)).toEqual({
      address: 'ش ١٩ خلف البنك الاهلي القطري 716، النافورة',
      phone: '+201012345678',
      name: 'منى',
      amount: null,
    });
  });
  it('joins an address that is split under its label', () => {
    const text =
      'التليفون\nالموبايل 01234567890\nالعميل أحمد سمير\nالعنوان 0\n\nالشارع .شارع مكه\nالمنطقة .حدائق الأهرام\nالطابق .0 الشقة .\nعلامة مميزة\n1671638455259';
    expect(readReceipt(text)).toEqual({
      address: 'الشارع .شارع مكه، حدائق الأهرام',
      phone: '+201234567890',
      name: 'أحمد سمير',
      amount: null,
    });
  });
  it("doesn't take the shop's own address and number", () => {
    expect(
      readReceipt(
        'محلات اولاد الحاج رجب\nعمارة 1 بجوار وزارة التعليم\n01091491426\nالعميل: نقدي\nكرنب 16.00\nت: 01012345678',
      ),
    ).toMatchObject({ address: '', name: '' });
    expect(readReceipt('')).toEqual({ address: '', phone: '', name: '', amount: null });
  });
  it('tells the address of the customer from the one the shop prints', () => {
    const customer = 'العميل: منى\nموبايل: 01012345678\nالعنوان: 12 شارع مكه\nالدور 3';
    const theirs = { address: '12 شارع مكه، الدور 3', phone: '+201012345678', name: 'منى' };
    const own = 'صيدلية الهرم\nالعنوان: 5 شارع النصر حدائق الأهرام\nت: 01099999999\nفاتورة رقم 12';
    expect(readReceipt(`${own}\n${customer}\nالإجمالي 90`)).toEqual({ ...theirs, amount: 90 });
    // At the end, and with no number of the receipt to tell them apart.
    expect(readReceipt(`${customer}\nالإجمالي 90\nالعنوان: 5 شارع النصر`)).toEqual({ ...theirs, amount: 90 });
    expect(readReceipt(`العنوان: 5 شارع النصر\n${customer}`)).toMatchObject(theirs);
    expect(readReceipt('العنوان: 5 شارع النصر\nعنوان التوصيل: 12 شارع مكه')).toMatchObject({ address: '12 شارع مكه' });
    // Alone on the receipt.
    expect(readReceipt(`${own}\nالإجمالي 90`)).toEqual({ address: '', phone: '', name: '', amount: 90 });
    expect(readReceipt('العنوان: 5 شارع النصر\nفاتورة رقم 12\nالعميل: منى\nموبايل: 01012345678')).toMatchObject({ address: '', name: 'منى' });
    expect(readReceipt('عنوان الفرع: 5 شارع النصر').address).toBe('');
  });
  it('knows the address and the number of its own shop', () => {
    const shop = { address: '5 شارع النصر، حدائق الأهرام', phones: ['+201099999999'] };
    expect(readReceipt('العنوان: 5 ش النصر\nت: 01099999999\nالإجمالي 90', shop)).toEqual({ address: '', phone: '', name: '', amount: 90 });
    // The customer may live in the same street.
    expect(readReceipt('العنوان: 9 شارع النصر حدائق الأهرام', shop).address).toBe('9 شارع النصر حدائق الأهرام');
  });
  it('takes an address with no label under the name of the customer', () => {
    expect(readReceipt('صيدلية الهرم\nالعميل: منى\nشارع مكه عمارة 12\nالدور 3\nبنادول 30').address).toBe('شارع مكه عمارة 12، الدور 3');
  });
});

describe('the total of a receipt', () => {
  const amount = (text: string) => readReceipt(text).amount;
  // As the model read real ones.
  it('is what is paid in the end', () => {
    expect(amount('اجمالي: 556.17\n14% VAT: 77.87\nاجمالي المستحق: 634.04\nCash: 634.04')).toBe(634.04);
    expect(amount('<table><tr><th>الإجمالي</th><th>103.30</th></tr><tr><td>الصافي:</td><td>93.20</td><td>الخصم:</td><td>10.30</td></tr></table>')).toBe(93.2);
    expect(amount('الصافي: 555.00\nالمطلوب: 555.00\nالمتبقى: 0.00\nالمدفوع: 600.00')).toBe(555);
    expect(amount('SalesTax 14% LE6.75\nTotal Amount LE652.40\nNet Amount LE652.40')).toBe(652.4);
    expect(amount('Sale Subtotal: 1,265.00 L.E\nReceipt Total: 1,275.00 L.E')).toBe(1275);
  });
  it('is found under, before and after its word', () => {
    expect(amount('# FINAL TOTAL\n868.99')).toBe(868.99);
    expect(amount('الإجمالي الضريبة الخصم الصافي\n358.570 .000 8.5 350.07')).toBe(350.07);
    expect(amount('<tr><td>المدفوع</td><td></td><td>الاجمالي</td><td>373.84</td></tr>\nالباقي الخصم 0')).toBe(373.84);
    expect(amount('160.00 Total:')).toBe(160);
    expect(amount('الإجمالي 3 232.00')).toBe(232);
    expect(amount('الإجمالي ١٬٢٥٠٫٥٠ جنيه')).toBe(1250.5);
    expect(amount('الإجمالي شامل 14% ضريبة: 232')).toBe(232);
  });
  it('says nothing rather than a wrong sum', () => {
    expect(amount('الصنف السعر الكمية الإجمالي\nبنادول 30 1 30')).toBeNull();
    // 204.56 and 85.00, with the point read as a digit.
    expect(amount('الإجمالي ٢٠٤٠٥٦ جنيه')).toBeNull();
    expect(amount('الإجمالي ٨٥٠٠٠')).toBeNull();
    expect(amount('الإجمالي 12,500')).toBe(12500);
    expect(amount('الإجمالي\nشكرا لزيارتكم')).toBeNull();
    expect(amount('Total items: 5')).toBeNull();
  });
});

describe('parseMoney', () => {
  it('reads what people type', () => {
    expect(['150', '١٥٠', ' 1,250.50 ', '٢٠٫٥', '20,5', '0', '.5'].map(parseMoney)).toEqual([150, 150, 1250.5, 20.5, 20.5, 0, 0.5]);
    expect(['', '-5', 'مية', '1 2', '5ج'].map(parseMoney)).toEqual([null, null, null, null, null]);
  });
});
