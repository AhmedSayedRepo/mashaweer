import { describe, expect, it } from 'vitest';
import { codeFromText, isValidOtp, normalizeEgyptPhone, toLocalEgyptPhone, toWesternDigits } from './phone';

describe('toWesternDigits', () => {
  it('converts Arabic-Indic and Persian digits', () => {
    expect(toWesternDigits('٠١٢٣٤٥٦٧٨٩')).toBe('0123456789');
    expect(toWesternDigits('۰۱۲۳')).toBe('0123');
  });
});

describe('normalizeEgyptPhone', () => {
  it.each([
    ['01012345678', '+201012345678'],
    ['0111 234 5678', '+201112345678'],
    ['+20 122-345-6789', '+201223456789'],
    ['00201512345678', '+201512345678'],
    ['201012345678', '+201012345678'],
    ['1012345678', '+201012345678'],
    ['٠١٠١٢٣٤٥٦٧٨', '+201012345678'],
  ])('%s -> %s', (input, expected) => {
    expect(normalizeEgyptPhone(input)).toBe(expected);
  });

  it.each(['', '0101234567', '010123456789', '01312345678', '0221234567', '+44 7700 900123', 'abc'])(
    'rejects %s',
    (input) => {
      expect(normalizeEgyptPhone(input)).toBeNull();
    },
  );
});

describe('isValidOtp', () => {
  it('accepts 6 digits, also in Arabic digits', () => {
    expect(isValidOtp('123456')).toBe(true);
    expect(isValidOtp('١٢٣٤٥٦')).toBe(true);
  });
  it('rejects anything else', () => {
    expect(isValidOtp('12345')).toBe(false);
    expect(isValidOtp('1234567')).toBe(false);
    expect(isValidOtp('12a456')).toBe(false);
  });
});

describe('toLocalEgyptPhone', () => {
  it('shows E.164 numbers the way Egyptians write them', () => {
    expect(toLocalEgyptPhone('+201000000011')).toBe('01000000011');
    expect(toLocalEgyptPhone('201000000011')).toBe('01000000011');
  });
  it('leaves anything else as is', () => {
    expect(toLocalEgyptPhone('+447700900123')).toBe('+447700900123');
  });
});

describe('codeFromText', () => {
  it('finds the 6-digit code in what was copied', () => {
    expect(codeFromText(' 482913\n')).toBe('482913');
    expect(codeFromText('كود الدخول لتطبيق مشاوير: ٤٨٢٩١٣\nصالح 10 دقايق.')).toBe('482913');
  });
  it('takes neither a phone number nor nothing', () => {
    expect(codeFromText('01012345678')).toBeNull();
    expect(codeFromText('')).toBeNull();
  });
});
