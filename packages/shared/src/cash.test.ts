import { describe, expect, it } from 'vitest';
import { groupCash, isTransfer, ordersCountAr, relayLinkCode, transferStateAr } from './cash';

const row = (id: string, who: string, amount: number | string, delivered_at: string) => ({ order_id: id, who, amount_egp: amount as number, delivered_at });

describe('groupCash', () => {
  it('adds up what each person holds, the longest wait first', () => {
    const groups = groupCash(
      [row('1', 'سيد', 100, '2026-12-23T10:00:00Z'), row('2', 'محمود', 50, '2026-12-23T09:00:00Z'), row('3', 'سيد', '200.50', '2026-12-22T10:00:00Z')],
      (r) => r.who,
    );
    expect(groups.map((g) => [g.key, g.total, g.since])).toEqual([
      ['سيد', 300.5, '2026-12-22T10:00:00Z'],
      ['محمود', 50, '2026-12-23T09:00:00Z'],
    ]);
    // Oldest first inside too.
    expect(groups[0]!.rows.map((r) => r.order_id)).toEqual(['3', '1']);
  });

  it('is empty when nothing is out', () => {
    expect(groupCash([], () => '')).toEqual([]);
  });
});

it('counts orders the way people say it', () => {
  expect([1, 2, 3, 10, 11, 25].map(ordersCountAr)).toEqual(['أوردر واحد', 'أوردرين', '3 أوردرات', '10 أوردرات', '11 أوردر', '25 أوردر']);
});

it('money sent by transfer is not with the courier, unless the shop did not find it', () => {
  expect([null, 'refused', 'waiting', 'checking', 'no_sms', 'mismatch', 'duplicate', 'confirmed'].map(isTransfer)).toEqual([false, false, true, true, true, true, true, true]);
});

describe('transferStateAr', () => {
  it('says what to do about each state', () => {
    for (const s of ['waiting', 'checking', 'no_sms', 'mismatch', 'duplicate', 'confirmed']) expect(transferStateAr(s)).toMatch(/[ء-ي]/);
    expect(transferStateAr('waiting')).not.toBe(transferStateAr('checking'));
  });
  it('reads a state it does not know as waiting', () => {
    expect(transferStateAr('something new')).toBe(transferStateAr('waiting'));
  });
});

it('puts all that Relay needs in one line', () => {
  expect(relayLinkCode('https://abc.supabase.co/', 'sb_publishable_x', 'ab12')).toBe('https://abc.supabase.co|sb_publishable_x|ab12');
});
