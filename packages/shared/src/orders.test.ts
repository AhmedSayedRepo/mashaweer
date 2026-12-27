import { describe, expect, it } from 'vitest';
import { customersCountAr, splitOrderNote, formatDistanceAr, formatEgp, isLostCourier, isSilentCourier, isStaleOrder, locationMessageAr, loginCodeMessageAr, minutesAgoAr, parseLatLng, trackMessageAr, whatsAppLink } from './orders';
import { codeFromText } from './phone';

const now = Date.parse('2026-12-21T12:00:00Z');

describe('isStaleOrder', () => {
  it('flags a requested order after 3 minutes', () => {
    expect(isStaleOrder('requested', '2026-12-21T11:57:00Z', now)).toBe(true);
    expect(isStaleOrder('requested', '2026-12-21T11:57:30Z', now)).toBe(false);
  });
  it('never flags an accepted order', () => {
    expect(isStaleOrder('accepted', '2026-12-21T10:00:00Z', now)).toBe(false);
  });
});

describe('formatting', () => {
  it('formats distances', () => {
    expect(formatDistanceAr(347)).toBe('350 م');
    expect(formatDistanceAr(2380)).toBe('2.4 كم');
    expect(formatDistanceAr(null)).toBe('');
  });
  it('formats money', () => {
    expect(formatEgp(25)).toBe('25 جنيه');
    expect(formatEgp('12.50')).toBe('12.5 جنيه');
  });
  it('says how long ago', () => {
    expect(minutesAgoAr('2026-12-21T11:59:40Z', now)).toBe('دلوقتي');
    expect(minutesAgoAr('2026-12-21T11:58:00Z', now)).toBe('من دقيقتين');
    expect(minutesAgoAr('2026-12-21T11:55:00Z', now)).toBe('من 5 دقايق');
    expect(minutesAgoAr('2026-12-21T10:50:00Z', now)).toBe('من ساعة و 10 دقايق');
  });
});

describe('parseLatLng', () => {
  it('reads plain coordinates, also with Arabic digits', () => {
    expect(parseLatLng('29.9770, 31.0870')).toEqual({ lat: 29.977, lng: 31.087 });
    expect(parseLatLng('٢٩٫٩٧٧, ٣١٫٠٨٧')).toEqual({ lat: 29.977, lng: 31.087 });
  });
  it('reads Google Maps links', () => {
    expect(parseLatLng('https://www.google.com/maps/@29.9771,31.0871,17z')).toEqual({ lat: 29.9771, lng: 31.0871 });
    expect(parseLatLng('https://maps.google.com/?q=29.98,31.09')).toEqual({ lat: 29.98, lng: 31.09 });
  });
  it('gives up on short links and text', () => {
    expect(parseLatLng('https://maps.app.goo.gl/abc')).toBeNull();
    expect(parseLatLng('شارع 9')).toBeNull();
  });
});

describe('trackMessageAr', () => {
  const base = { shop_name: 'صيدلية الهرم', track_token: 'abc', customer_name: 'منى', courier_name: 'محمود علي' };
  it('says the order is out with the courier once picked up', () => {
    expect(trackMessageAr({ ...base, status: 'picked_up' })).toBe(
      'أهلاً منى،\nطلبك من *صيدلية الهرم* خرج مع الطيار *محمود* وفي الطريق ليك.\n\nتابع طلبك على الخريطة:\nhttps://mashaweer-landing.vercel.app/t/abc',
    );
  });
  it('works without names', () => {
    expect(trackMessageAr({ ...base, status: 'requested', customer_name: '', courier_name: null })).toMatch(/^أهلاً بحضرتك،\nطلبك من \*صيدلية الهرم\* بيتجهّز\./);
  });
  it('gives the customer the delivery code on its own line, before the link', () => {
    const text = trackMessageAr({ ...base, status: 'picked_up', delivery_code: '4071' });
    expect(text).toContain('\n\nكود التسليم: *4071*\nقوله للطيار لما تستلم الطلب، مش قبل كده.\n\n');
    expect(text.endsWith('/t/abc')).toBe(true);
    expect(trackMessageAr({ ...base, status: 'picked_up', delivery_code: null })).not.toContain('كود');
  });
  it('keeps the bold whole when a shop has a star in its name', () => {
    expect(trackMessageAr({ ...base, shop_name: 'سوبر * ستار*', status: 'requested' })).toContain('*سوبر  ستار* بيتجهّز');
  });
  it('tells someone signing in their code', () => {
    expect(loginCodeMessageAr('482913')).toContain('أهلاً بحضرتك،\nده كود الدخول لتطبيق *مشاوير*.\n\nكود الدخول: *482913*\n');
    expect(loginCodeMessageAr('482913', ' منى ')).toContain('أهلاً منى،\n');
    // It ends with the site's address, which WhatsApp shows with its picture.
    expect(loginCodeMessageAr('482913').endsWith('\nhttps://mashaweer-landing.vercel.app')).toBe(true);
    // The whole message pasted in the app gives the code, not the minutes.
    expect(codeFromText(loginCodeMessageAr('482913', 'منى'))).toBe('482913');
  });
  it('builds a wa.me link without the plus', () => {
    expect(whatsAppLink('+201234567890', 'a b')).toBe('https://wa.me/201234567890?text=a%20b');
  });
});

describe('distanceMeters', () => {
  it('measures about a kilometre across Hadayek El Ahram', async () => {
    const { distanceMeters } = await import('./orders');
    const d = distanceMeters({ lat: 29.976, lng: 31.085 }, { lat: 29.985, lng: 31.085 });
    expect(Math.round(d / 10) * 10).toBe(1000);
    expect(distanceMeters({ lat: 1, lng: 1 }, { lat: 1, lng: 1 })).toBe(0);
  });
});

describe('isLostCourier', () => {
  const now = Date.parse('2026-12-22T12:00:00Z');
  const at = (min: number) => new Date(now - min * 60_000).toISOString();

  it('flags a courier with an order whose last position is over 5 minutes old', () => {
    expect(isLostCourier({ status: 'picked_up', accepted_at: at(30) }, at(6), now)).toBe(true);
    expect(isLostCourier({ status: 'accepted', accepted_at: at(30) }, at(4), now)).toBe(false);
  });
  it('gives a courier who just got the order 5 minutes to show up', () => {
    expect(isLostCourier({ status: 'accepted', accepted_at: at(2) }, at(60), now)).toBe(false);
    expect(isLostCourier({ status: 'accepted', accepted_at: at(2) }, null, now)).toBe(false);
    expect(isLostCourier({ status: 'accepted', accepted_at: at(6) }, null, now)).toBe(true);
  });
  it('only looks at orders a courier is carrying', () => {
    for (const status of ['requested', 'delivered', 'cancelled'] as const)
      expect(isLostCourier({ status, accepted_at: at(60) }, at(60), now)).toBe(false);
  });
});

describe('isSilentCourier', () => {
  const at = (minutesAgo: number) => new Date(now - minutesAgo * 60_000).toISOString();
  const onShift = { status: 'approved', is_available: true } as const;
  it('flags a courier on shift after 5 minutes without a position', () => {
    expect(isSilentCourier(onShift, at(4), now)).toBe(false);
    expect(isSilentCourier(onShift, at(5), now)).toBe(true);
    expect(isSilentCourier(onShift, null, now)).toBe(true);
  });
  it('leaves alone those who ended their shift or are suspended', () => {
    expect(isSilentCourier({ ...onShift, is_available: false }, at(60), now)).toBe(false);
    expect(isSilentCourier({ ...onShift, status: 'suspended' }, at(60), now)).toBe(false);
  });
});

describe('locationMessageAr', () => {
  it('says who asks, what to press, and carries the link', () => {
    const text = locationMessageAr({ customer_name: ' منى ', shop_name: 'صيدلية الهرم', token: 'abc' });
    expect(text).toContain('أهلاً منى، معاك صيدلية الهرم');
    expect(text).toContain('شارك موقعي');
    expect(text.endsWith('/l/abc')).toBe(true);
  });
});

describe('splitOrderNote', () => {
  const rough = 'الدبوس على الخريطة تقريبي، اسأل العميل على المكان بالظبط.';
  it('takes the rough-pin warning out of the note', () => {
    expect(splitOrderNote(`${rough} — الباب التاني`)).toEqual({ roughPin: true, note: 'الباب التاني' });
    expect(splitOrderNote(rough)).toEqual({ roughPin: true, note: '' });
  });
  it('leaves any other note as it is', () => {
    expect(splitOrderNote('الباب التاني')).toEqual({ roughPin: false, note: 'الباب التاني' });
    expect(splitOrderNote(null)).toEqual({ roughPin: false, note: '' });
  });
});

it('counts customers in Arabic', () => {
  expect([1, 2, 4, 25].map(customersCountAr)).toEqual(['عميل واحد', 'عميلين', '4 عملاء', '25 عميل']);
});
