import type { Lang } from '@mashaweer/shared/src/i18n';
import { requireOptionalNativeModule } from 'expo';
import { File, Paths } from 'expo-file-system';
import { I18nManager, Platform } from 'react-native';

// Imports nothing of the apps' own: it runs before any screen's words are read (see lang-init.ts).

/** The language picked in the header, kept on this phone like the look. */
const KEY = 'mashaweer-lang';

type Store = { getItem(k: string): string | null; setItem(k: string, v: string): void };
const browser = () => (globalThis as { localStorage?: Store }).localStorage;
const file = () => new File(Paths.document, KEY);

export function savedLang(): Lang {
  try {
    let saved: string | null | undefined = null;
    if (Platform.OS === 'web') saved = browser()?.getItem(KEY);
    else if (file().exists) saved = file().textSync();
    return saved === 'en' ? 'en' : 'ar';
  } catch {
    return 'ar';
  }
}

/** False when it couldn't be kept. */
export function saveLang(lang: Lang): boolean {
  try {
    if (Platform.OS === 'web') browser()?.setItem(KEY, lang);
    else file().writeSync(lang);
    return true;
  } catch {
    return false;
  }
}

/**
 * Older installed builds turn right to left on natively at every start, so English would come out
 * mirrored in them. The builds that leave the direction to the app carry the MashaweerDirection module.
 */
export const canPickLang = Platform.OS === 'web' || !!requireOptionalNativeModule('MashaweerDirection');

/** Lays the screens out for the language. True when it takes a restart to show. */
export function applyDirection(lang: Lang): boolean {
  if (Platform.OS === 'web') {
    // The browser build is left as it was for Arabic.
    const page = (globalThis as { document?: { documentElement: { dir: string; lang: string } } }).document?.documentElement;
    if (page && lang === 'en') Object.assign(page, { dir: 'ltr', lang: 'en' });
    return false;
  }
  const rtl = lang === 'ar';
  I18nManager.allowRTL(rtl);
  I18nManager.forceRTL(rtl);
  return I18nManager.isRTL !== rtl;
}
