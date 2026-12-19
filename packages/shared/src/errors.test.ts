import { describe, expect, it } from 'vitest';
import { errorMessageAr } from './errors';

describe('errorMessageAr', () => {
  it('maps known database error codes to Arabic', () => {
    expect(errorMessageAr({ message: 'subscription_inactive' })).toBe('اشتراك المحل منتهي. كلّم الإدارة عشان تجدّده.');
    expect(errorMessageAr({ message: 'order_already_taken' })).toBe('طيار تاني قبل الأوردر ده قبلك.');
  });
  it('falls back to a generic message', () => {
    expect(errorMessageAr({ message: 'something weird' })).toBe('حصلت مشكلة. جرّب تاني.');
    expect(errorMessageAr(null)).toBe('حصلت مشكلة. جرّب تاني.');
  });
});
