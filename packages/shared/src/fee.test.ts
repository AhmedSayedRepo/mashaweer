import { expect, it } from 'vitest';
import { canDecideFee, transferBadgeAr, transferReasonAr, transferStanding } from './fee';

const t = (state: string, more: Partial<{ amount_found: number; received_at: string; received_via: string }> = {}) => ({
  state,
  amount_egp: 95,
  ...more,
});

it('sorts a transfer into waiting, accepted or rejected', () => {
  expect(['waiting', 'checking', 'no_sms'].map((s) => transferStanding(t(s)))).toEqual(['waiting', 'waiting', 'waiting']);
  expect(['mismatch', 'duplicate', 'refused'].map((s) => transferStanding(t(s)))).toEqual(['rejected', 'rejected', 'rejected']);
  expect(transferStanding(t('confirmed'))).toBe('accepted');
  expect(transferStanding(t('mismatch', { received_at: '2026-12-25T10:00:00Z' }))).toBe('accepted');
});

it('says why one was not accepted', () => {
  expect(transferReasonAr(t('mismatch', { amount_found: 90 }))).toContain('90');
  expect(transferReasonAr(t('duplicate'))).toBe('نفس الصورة اتبعتت قبل كده.');
  expect(transferReasonAr(t('refused'), 'shop')).toContain('المحل');
  expect(transferReasonAr(t('confirmed'))).toBe('');
});

it('says who accepted it', () => {
  expect(transferBadgeAr(t('confirmed'), 'relay')).toBe('من رسالة البنك');
  expect(transferBadgeAr(t('confirmed'), 'admin')).toBe('أكّدته الإدارة');
  expect(transferBadgeAr(t('waiting', { received_at: 'x', received_via: 'shop' }))).toBe('أكّده المحل');
});

it('leaves a decided fee alone', () => {
  expect(canDecideFee('no_sms')).toBe(true);
  expect(canDecideFee('confirmed')).toBe(false);
  expect(canDecideFee('refused')).toBe(false);
});
