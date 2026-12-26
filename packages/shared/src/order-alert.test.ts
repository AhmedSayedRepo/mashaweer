import { afterEach, describe, expect, it } from 'vitest';
import { setWords } from './i18n';
import { ALERT_SECONDS, alertSeconds, areaText, pickAlert } from './order-alert';

const order = (id: string, more: Partial<{ mine: boolean; offer_until: string | null; requested_at: string }> = {}) => ({
  id,
  mine: false,
  offer_until: null,
  requested_at: '2026-12-24T12:00:00Z',
  ...more,
});

describe('pickAlert', () => {
  it('rings for nothing on the first board', () => {
    expect(pickAlert(null, [order('a')])).toBeNull();
  });
  it('rings for an order that was not there before, once', () => {
    expect(pickAlert(new Set(['a']), [order('a'), order('b')])).toBe('b');
    expect(pickAlert(new Set(['a', 'b']), [order('a'), order('b')])).toBeNull();
  });
  it('leaves out the order in hand', () => {
    expect(pickAlert(new Set(), [order('a', { mine: true })])).toBeNull();
  });
  it('takes the one offered to this courier alone first, then the newest', () => {
    const old = order('old', { requested_at: '2026-12-24T11:00:00Z' });
    const offered = order('offered', { requested_at: '2026-12-24T10:00:00Z', offer_until: '2026-12-24T12:00:45Z' });
    expect(pickAlert(new Set(), [old, order('new'), offered])).toBe('offered');
    expect(pickAlert(new Set(), [old, order('new')])).toBe('new');
  });
});

describe('areaText', () => {
  afterEach(() => setWords(null));
  const area = 'حدائق الأهرام · حوالي 1.5 كم من المحل';
  it('says the area in the language of the app', () => {
    expect(areaText(area)).toBe(area);
    setWords({ '{0} · حوالي {1} كم من المحل': '{0} · about {1} km from the shop' });
    expect(areaText(area)).toBe('حدائق الأهرام · about 1.5 km from the shop');
  });
  it('leaves any other text alone', () => {
    setWords({ '{0} · حوالي {1} كم من المحل': '{0} · about {1} km from the shop' });
    expect(areaText('شارع 9، عمارة 12')).toBe('شارع 9، عمارة 12');
    expect(areaText('حدائق الأهرام')).toBe('حدائق الأهرام');
  });
});

describe('alertSeconds', () => {
  const now = Date.parse('2026-12-24T12:00:00Z');
  it('counts the rest of the offer', () => {
    expect(alertSeconds('2026-12-24T12:00:30Z', now)).toBe(30);
  });
  it('falls back without an offer, or when the clocks disagree', () => {
    expect(alertSeconds(null, now)).toBe(ALERT_SECONDS);
    expect(alertSeconds('2026-12-24T11:59:00Z', now)).toBe(ALERT_SECONDS);
    expect(alertSeconds('2026-12-24T13:00:00Z', now)).toBe(ALERT_SECONDS);
  });
});
