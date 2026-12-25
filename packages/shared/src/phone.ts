const EASTERN_DIGITS = /[\u0660-\u0669\u06F0-\u06F9]/g;

/** Converts Arabic-Indic (٠-٩) and Persian (۰-۹) digits to 0-9. */
export function toWesternDigits(input: string): string {
  return input.replace(EASTERN_DIGITS, (d) => String((d.charCodeAt(0) & 0xf) % 10));
}

/**
 * Normalizes an Egyptian mobile number to E.164 (+201XXXXXXXXX), the format Supabase Auth uses.
 * Accepts local (010...), international (+20 / 0020 / 20) and digits-only input with spaces or dashes.
 * Returns null for anything that is not a 10/11/12/15 Egyptian mobile number.
 */
export function normalizeEgyptPhone(input: string): string | null {
  let digits = toWesternDigits(input).replace(/[\s\-().]/g, '');
  if (!/^\+?\d+$/.test(digits)) return null;
  digits = digits.replace(/^\+/, '');
  if (digits.startsWith('0020')) digits = digits.slice(4);
  else if (digits.startsWith('20') && digits.length === 12) digits = digits.slice(2);
  else if (digits.startsWith('0')) digits = digits.slice(1);
  return /^1[0125]\d{8}$/.test(digits) ? `+20${digits}` : null;
}

/** Supabase phone OTP codes are 6 digits. */
export function isValidOtp(code: string): boolean {
  return /^\d{6}$/.test(toWesternDigits(code.trim()));
}

/** The sign-in code in something copied from the mail or a message: the first run of exactly 6 digits. */
export function codeFromText(text: string): string | null {
  return toWesternDigits(text).match(/\d+/g)?.find((run) => run.length === 6) ?? null;
}

/** +201012345678 or 201012345678 -> 01012345678 (how numbers are written in Egypt). Other input is returned as is. */
export function toLocalEgyptPhone(e164: string): string {
  const m = /^\+?20(1[0125]\d{8})$/.exec(e164);
  return m ? `0${m[1]}` : e164;
}
