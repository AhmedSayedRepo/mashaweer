import { describe, expect, it } from 'vitest';
import { parseMoney, mergeReads, readReceipt } from './receipt-text';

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
      '# مطبخ الاختبار\nCall Center\nCash\n444\nDate : 20/10/2021 Time In : 03:22:41\nPhone : 01012345678 Time Out : 03:22:00\nGuestNo : 1\nName : منى\nAddress : ش ١٩ خلف الميدان الجديد 100\nLocation : النافورة\nFlat : Floor :\nSign\n<table>\n<thead>\n<tr><th>Total</th><th>Price</th></tr>\n</thead></table>';
    expect(readReceipt(text)).toEqual({
      address: 'ش ١٩ خلف الميدان الجديد 100، النافورة',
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
        'محلات الاختبار\nعمارة 1 بجوار الميدان\n01000000000\nالعميل: نقدي\nكرنب 16.00\nت: 01012345678',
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
  // The layout of a real point-of-sale receipt, with made-up people: every label over its value.
  it('reads a form that puts each value under its label, and two numbers on one line', () => {
    const table = '<table>\n<thead>\n<tr><th>Qty</th><th>Price</th><th>Item Name</th><th>Total</th></tr>\n</thead>\n<tbody>\n<tr><td>0.50</td><td>250.00</td><td>صنف</td><td>190.50</td></tr>\n</tbody>\n</table>';
    expect(readReceipt(`كود\nالاسم\nسامح / منصور\nتليفون\n01012345678 01198765432\nالعنوان\n17\nالحي\nالدور\nالأرضي\nشقه\n305\n${table}\nالصافي 215.50\n215.50`)).toEqual({
      address: '17، الدور الأرضي، شقه 305',
      phone: '+201012345678',
      name: 'سامح / منصور',
      amount: 215.5,
    });
    expect(readReceipt(`كود\nالاسم / نور\nتليفون 01012345678 01198765432\nالعنوان 134\nالحي 1\nالدور 1 شقه شمال\n${table}\nالصافي 1,150.75`)).toEqual({
      address: '134، الحي 1، الدور 1 شقه شمال',
      phone: '+201012345678',
      name: 'نور',
      amount: 1150.75,
    });
  });
  it('finds a number with no label beside the customer, and never the number of the shop', () => {
    const shop = { address: '', phones: ['+201099999999'] };
    expect(readReceipt('العميل: منى\n01012345678\nالعنوان: 12 شارع مكه').phone).toBe('+201012345678');
    expect(readReceipt('العنوان: 12 شارع مكه\n٠١٠١٢٣٤٥٦٧٨ - ٠١١٩٨٧٦٥٤٣٢').phone).toBe('+201012345678');
    expect(readReceipt('العميل: منى\nموبيل: 01012345678').phone).toBe('+201012345678');
    expect(readReceipt('العميل: منى\nتليفون\n01099999999 01012345678', shop).phone).toBe('+201012345678');
    // Printed with the name of the shop, well over the customer.
    expect(readReceipt('صيدلية الهرم\n01055555555\nفاتورة رقم 12\nكاشير 3\nالعميل: منى\nالعنوان: 12 شارع مكه').phone).toBe('');
    // A bar code is not a number to call.
    expect(readReceipt('العنوان: 12 شارع مكه\n1671638455259').phone).toBe('');
  });
  it('takes a district written with ى', () => {
    expect(readReceipt('العنوان 12 عمارة الزهور\nالحى الشيخ زايد\nالدور 3 شقه 4').address).toBe('12 عمارة الزهور، الحى الشيخ زايد، الدور 3 شقه 4');
  });
  it('leaves a label empty when what follows it is not its value', () => {
    expect(readReceipt('العنوان: 12 شارع مكه\nالدور\nبنادول 30').address).toBe('12 شارع مكه');
    expect(readReceipt('العنوان: 12 شارع مكه\nشقه\n30.00').address).toBe('12 شارع مكه');
    expect(readReceipt('العنوان: 12 شارع مكه\nعلامة مميزة\n1671638455259').address).toBe('12 شارع مكه');
    expect(readReceipt('الاسم\nتليفون\n01012345678').name).toBe('');
  });

  // In Hadayek El Ahram a building is "45 أ", and the model reads that أ as the digit 1.
  it('gives back the letter of a block that was read as 1', () => {
    const shop = { address: '', phones: [], blocks: true };
    const read = (building: string, district: string) => readReceipt(`العنوان ${building}\nالحي ${district}\nالدور 1 شقه شمال`, shop);
    expect(read('145', '1')).toMatchObject({ address: '45 أ، الدور 1 شقه شمال', fixed: true });
    expect(read('١٤٥', '١')).toMatchObject({ address: '45 أ، الدور 1 شقه شمال' });
    expect(read('45 أ', '1')).toMatchObject({ address: '45 أ، الدور 1 شقه شمال' });
    expect(read('45 1', 'أ')).toMatchObject({ address: '45 أ، الدور 1 شقه شمال' });
    // Read left to right, or as a Latin letter.
    expect(read('1 45', '1')).toMatchObject({ address: '45 أ، الدور 1 شقه شمال' });
    expect(read('45 l', '1')).toMatchObject({ address: '45 أ، الدور 1 شقه شمال' });
    expect(readReceipt('العنوان\n145\nالحي\n1\nالدور\nالأرضي', shop).address).toBe('45 أ، الدور الأرضي');
    expect(readReceipt('العنوان\n45\nالحي\nأ', shop).address).toBe('45 أ');
  });
  it('leaves a number alone when nothing says it holds a letter', () => {
    const shop = { address: '', phones: [], blocks: true };
    const address = (words: string, s: typeof shop | undefined = shop) => readReceipt(words, s);
    expect(address('العنوان 145\nالحي أ')).toEqual({ address: '145 أ', phone: '', name: '', amount: null });
    expect(address('العنوان 145\nالحي ب').address).toBe('145 ب');
    expect(address('العنوان 145\nالدور 1').address).toBe('145، الدور 1');
    expect(address('العنوان 105\nالحي 1').address).toBe('105 أ');
    expect(address('العنوان 145 ج\nالحي 1').address).toBe('145 ج، الحي 1');
    // Elsewhere districts have numbers.
    expect(address('العنوان 145\nالحي 1', { ...shop, blocks: false }).address).toBe('145، الحي 1');
  });
  // The district is a letter there, and the pin needs it beside the number of the building.
  it('puts the letter of the district beside the building, once', () => {
    const shop = { address: '', phones: [], blocks: true };
    const read = (building: string, district = 'و') => readReceipt(`العنوان ${building}\nالحي ${district}\nالدور 2 شقه 3`, shop);
    expect(read('317')).toEqual({ address: '317 و، الدور 2 شقه 3', phone: '', name: '', amount: null });
    expect(read('317 و').address).toBe('317 و، الدور 2 شقه 3');
    expect(read('و 317').address).toBe('و 317، الدور 2 شقه 3');
    expect(read('عمارة 317').address).toBe('عمارة 317 و، الدور 2 شقه 3');
    expect(read('317', 'هـ').address).toBe('317 هـ، الدور 2 شقه 3');
    expect(readReceipt('العنوان 317 الحي و\nالدور 2', shop).address).toBe('317 و، الدور 2');
    // Another letter beside the number, or no number to put it beside: as it was written.
    expect(read('317 ج').address).toBe('317 ج، الحي و، الدور 2 شقه 3');
    expect(read('شارع مكه').address).toBe('شارع مكه، الحي و، الدور 2 شقه 3');
    expect(read('317', 'الشيخ زايد').address).toBe('317، الحي الشيخ زايد، الدور 2 شقه 3');
    expect(readReceipt('العنوان 317\nالحي و', { ...shop, blocks: false }).address).toBe('317، الحي و');
  });
  // The model has written "الحي" as "المحى" and "الحمى": right under the address, one letter is the district.
  it('takes the district right under the address however its label is spelt', () => {
    const shop = { address: '', phones: [], blocks: true };
    for (const label of ['الحمى', 'المحى', 'الحنى'])
      expect(readReceipt(`العنوان 317\n${label} و\nالدور 2 شقه يمين المصعد`, shop).address).toBe('317 و، الدور 2 شقه يمين المصعد');
    // Under the label: the number, then the district.
    expect(readReceipt('العنوان\n317\nالحمى و', shop).address).toBe('317 و');
    // Not one letter, or not right under it.
    expect(readReceipt('العنوان 317\nالمبلغ 5', shop).address).toBe('317');
    expect(readReceipt('العنوان 317\nبنادول 30\nالحمى و', shop).address).toBe('317');
  });
  // As the model wrote a real one, with made-up people: a hamza under the label of the name, and م in الحي.
  it('keeps the name, the district and the floor when their labels are misspelt', () => {
    const words = '<table>\n<thead>\n<tr><th>الإسم</th><th colspan="3">كريم صابر</th></tr>\n</thead>\n<tbody>\n<tr><td>تليفون</td><td>01012345678</td><td>01198765432</td><td></td></tr>\n<tr><td>العنوان</td><td colspan="3">317</td></tr>\n<tr><td>المحى</td><td colspan="3">و</td></tr>\n<tr><td>الدور</td><td>2</td><td>شقه</td><td>3</td></tr>\n</tbody>\n</table>\nالإجمالي 500.00\nخدمة توصيل 25.00\nالصافي 525.00';
    expect(readReceipt(words, { address: '', phones: [], blocks: true })).toEqual({
      address: '317 و، الدور 2 شقه 3',
      phone: '+201012345678',
      name: 'كريم صابر',
      amount: 500,
      delivery: 25,
    });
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
  it('is the الصافي, and nothing else, on a receipt that has that line', () => {
    expect(amount('الاجمالى 900.00\nخدمه توصيل 25.00\nالصافى 925.00\nالمدفوع نقدا 1,000.00')).toBe(900);
    expect(amount('الصافي 925.00\nالمطلوب 5,925.00')).toBe(925);
    // A payment against the balance: nothing to collect is written.
    expect(amount('الاجمالى\nالصافى\nالرصيد السابق 5,000.00\nالمدفوع نقدا 1,000.00\nالرصيد الجديد 4,000.00')).toBeNull();
    expect(amount('الصافى\n5,000.00\nالرصيد السابق\nالرصيد الجديد')).toBeNull();
    expect(amount('الاجمالى 900.00\nالصافى\nشكرا')).toBeNull();
  });
  it('collects only the delivery fee on a receipt sold on credit', () => {
    const read = (text: string) => readReceipt(text);
    const nothing = { address: '', phone: '', name: '', amount: null };
    const sale = 'الاجمالى 900.00\nالصافى 900.00\nالرصيد السابق 5,000.00';
    expect(read(`${sale}\nاجل 900.00\nالرصيد الجديد 5,900.00`)).toEqual({ ...nothing, credit: 'all' });
    expect(read(`${sale}\nآجل\n900.00`)).toEqual({ ...nothing, credit: 'all' });
    expect(read('الاجمالى 900.00\nخدمه توصيل 25.00\nالصافى 925.00\nالمبلغ الآجل 900.00')).toEqual({ ...nothing, credit: 'all', delivery: 25 });
    // A part of it, or a sum that can't be compared: the shop writes what is left.
    expect(read(`${sale}\nاجل 300.00`)).toEqual({ ...nothing, credit: 'part' });
    expect(read('الصافى\nاجل 300.00')).toEqual({ ...nothing, credit: 'part' });
    // Paid in cash, and a footer that only has the word.
    for (const text of [`${sale}\nاجل 0.00`, `${sale}\nمن أجل خدمتكم 24 ساعة`]) expect(read(text)).toEqual({ ...nothing, amount: 900 });
  });
  it('splits the delivery service out of what is collected', () => {
    const read = (text: string) => readReceipt(text);
    expect(read('الاجمالى 900.50\nخدمه توصيل 25.00\nالصافى 925.50\nالمدفوع نقدا 925.50')).toMatchObject({ amount: 900.5, delivery: 25 });
    // A row of the items, as the model read one, with a letter short.
    expect(read('<tr><td colspan="3">خدمه توصل</td><td>25.00</td></tr>\nالصافي 215.50')).toMatchObject({ amount: 190.5, delivery: 25 });
    expect(read('رسوم التوصيل\n100.00\nالمطلوب 900.00')).toMatchObject({ amount: 800, delivery: 100 });
    // Not in the sum, or not on the receipt: the sum as it is.
    for (const text of ['الاجمالى 900.00\nخدمه توصيل 25.00\nالصافى 900.00', 'الاجمالى 900.00\nالصافى 900.00', 'خدمة التوصيل متاحة 24 ساعة\nالصافى 900.00'])
      expect(read(text)).toEqual({ address: '', phone: '', name: '', amount: 900 });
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

describe('the quick reading and the full one', () => {
  it('takes the only تليفون line when the quick reading missed the name and address', () => {
    const words = 'تليفون 01012345678 01198765432\nاعنا نا\nالإجمالي 900.00\nالصافي 900.00';
    expect(readReceipt(words, undefined, true)).toEqual({ address: '', name: '', phone: '+201012345678', amount: 900 });
    expect(readReceipt(words).phone).toBe('');
    // Two such lines: one may be the shop's.
    expect(readReceipt(`تليفون 01512345678\n${words}`, undefined, true).phone).toBe('');
  });

  const none = { address: '', name: '', phone: '', amount: null };
  const full = { address: 'شارع 9', name: 'منى', phone: '+201012345678', amount: 900 };
  it('keeps what agrees, and fills what one of them missed', () => {
    expect(mergeReads({ ...none, phone: '+201012345678', amount: 900 }, full)).toEqual({ customer: full, differ: {} });
    expect(mergeReads(none, full)).toEqual({ customer: full, differ: {} });
    expect(mergeReads({ ...none, amount: 900 }, { ...full, amount: null }).customer.amount).toBe(900);
    // The full one missed the delivery line.
    expect(mergeReads({ ...none, amount: 875, delivery: 25 }, full)).toEqual({ customer: { ...full, amount: 875, delivery: 25 }, differ: {} });
  });
  it('keeps the first sum and mobile when the full reading differs, and says so', () => {
    expect(mergeReads({ ...none, phone: '+201198765432', amount: 980 }, full)).toEqual({
      customer: { ...full, phone: '+201198765432', amount: 980 },
      differ: { amount: [980, 900], phone: ['+201198765432', '+201012345678'] },
    });
  });
  it('takes the delivery out when only the full reading saw the line', () => {
    expect(mergeReads({ ...none, amount: 900 }, { ...full, amount: 875, delivery: 25 })).toEqual({
      customer: { ...full, amount: 875, delivery: 25 },
      differ: {},
    });
  });
  it('takes the quick mobile under a misspelt label', () => {
    const words = 'الاسم منى\nعنا 01012345678\nالعنوان 9';
    expect(readReceipt(words, undefined, true).phone).toBe('+201012345678');
    expect(readReceipt(words).phone).toBe('');
  });
  it('takes the model over a quick reading that stopped before the delivery', () => {
    expect(mergeReads({ ...none, amount: 640, delivery: 40 }, { ...full, amount: 680, delivery: 20 })).toEqual({
      customer: { ...full, amount: 680, delivery: 20 },
      differ: {},
    });
  });
  it('keeps the address over an items header that says فاتورة', () => {
    const words = 'تليفون 01012345678 01198765432\nالعنوان 9\nالدور 2 شقه 3\n<table><tr><th>1</th><th>Price</th><th>اسم الفاتورة</th><th>الاجمالي</th></tr><tr><td>90.00</td><td>الصافي</td></tr></table>';
    expect(readReceipt(words)).toEqual({ address: '9، الدور 2 شقه 3', name: '', phone: '+201012345678', amount: 90 });
  });
  it('finds the quick mobile over the address when the labels are lost', () => {
    const words = 'كاشير\nالامسم منى\nبين 01012345678 01198765432\nالعنوان 9';
    expect(readReceipt(words, undefined, true).phone).toBe('+201012345678');
  });
  it('is on credit when either one saw it', () => {
    for (const [first, second] of [
      [{ ...none, credit: 'all' as const }, full],
      [{ ...none, amount: 900 }, { ...full, amount: null, credit: 'all' as const }],
    ]) expect(mergeReads(first!, second!)).toEqual({ customer: { ...full, amount: null, credit: 'all' }, differ: {} });
    // When both speak, the full one's word.
    expect(mergeReads({ ...none, credit: 'all' }, { ...full, amount: null, credit: 'part' }).customer.credit).toBe('part');
  });
});

describe('parseMoney', () => {
  it('reads what people type', () => {
    expect(['150', '١٥٠', ' 1,250.50 ', '٢٠٫٥', '20,5', '0', '.5'].map(parseMoney)).toEqual([150, 150, 1250.5, 20.5, 20.5, 0, 0.5]);
    expect(['', '-5', 'مية', '1 2', '5ج'].map(parseMoney)).toEqual([null, null, null, null, null]);
  });
});

describe('a receipt with the name at the top, the address under the sums and the mobile starred out', () => {
  const head = 'صيدلية النور\nTel :\n01000000001\nالعميل : منى علي \\*\\*\\*123\\_\nالبائع : هدى\nفرع تجريبي ت: 01000000002';
  const sums = 'الإجمالى 320.00\nم. التوصيل: 15.00\nالصافى : 335.00\nالمطلوب : 335.00';
  const foot = 'العنوان : 14 شارع النخيل المعادي\nللشكاوى ت: 01000000003';
  const found = { address: '14 شارع النخيل المعادي', name: 'منى علي', phone: '', amount: 320, delivery: 15, hidden: true };

  it('takes nobody else’s number, and the delivery out of what is collected', () => {
    expect(readReceipt(`${head}\nرقم الفاتورة : 7\n${sums}\nتاريخ الفاتورة : 01/03/2026\n${foot}`)).toEqual(found);
  });
  it('reads the parts that the reader cuts out of it', () => {
    expect(readReceipt(`العميل : منى علي ***123_\n${foot}\n${sums}`)).toEqual(found);
  });
  it('doesn’t take the number at the head of the receipt in the quick reading', () => {
    const words = 'صيدلية النور\nTel:\n01000000001\nالعميلمنى علي\nالبائعهدى\nالعلوان 14 شارع النخيل';
    expect(readReceipt(words, undefined, true).phone).toBe('');
  });
  it('still takes a Tel that no shop name comes before', () => {
    expect(readReceipt('Name: منى\nTel: 01012345678\nAddress: 9 شارع النيل').phone).toBe('+201012345678');
  });
  it('lets no quick number past a starred one', () => {
    const first = { address: '', name: '', phone: '+201000000002', amount: 320, delivery: 15 };
    expect(mergeReads(first, found)).toEqual({ customer: found, differ: {} });
  });
});
