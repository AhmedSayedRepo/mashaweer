/**
 * The language of the phone apps. The Arabic in the code is what is shown; the English is looked up by
 * it, and only once an app sets it at its start (packages/mobile/src/lang-init.ts). The dashboard and
 * the server never do, so they stay Arabic.
 */
export type Lang = 'ar' | 'en';

// On the global object because eta.ts and rating.ts, which are copied into the public page, read it too.
const store = globalThis as { mashaweerWords?: Record<string, string> };

export function setWords(english: Record<string, string> | null) {
  store.mashaweerWords = english ?? undefined;
}

export const currentLang = (): Lang => (store.mashaweerWords ? 'en' : 'ar');

/** The words in the app's language. `{0}`, `{1}` take the values that follow. */
export function tr(ar: string, ...values: unknown[]): string {
  const text = store.mashaweerWords?.[ar] ?? ar;
  return values.length ? text.replace(/\{(\d+)\}/g, (_, i) => String(values[Number(i)] ?? '')) : text;
}

/** For dates and times. */
export const dateLocale = () => (currentLang() === 'en' ? 'en-GB' : 'ar-EG-u-nu-latn');
