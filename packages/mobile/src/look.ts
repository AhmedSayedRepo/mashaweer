import { File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

/** What the person picked in the app's settings. Auto follows the phone's dark mode and the clock (schemeFor). */
export type Look = 'auto' | 'light' | 'dark';

/** The same name the browser builds and their tests use. */
const KEY = 'mashaweer-scheme';

type Store = { getItem(k: string): string | null; setItem(k: string, v: string): void };
const browser = () => (globalThis as { localStorage?: Store }).localStorage;
const file = () => new File(Paths.document, KEY);

/**
 * Read synchronously: every stylesheet is built from the answer while the app is starting.
 * A file of the app's own, so it works in the installed apps without a new native module.
 */
export function savedLook(): Look {
  try {
    let saved: string | null | undefined = null;
    if (Platform.OS === 'web') saved = browser()?.getItem(KEY);
    else if (file().exists) saved = file().textSync();
    return saved === 'light' || saved === 'dark' ? saved : 'auto';
  } catch {
    return 'auto';
  }
}

/** False when it couldn't be kept. */
export function saveLook(look: Look): boolean {
  try {
    if (Platform.OS === 'web') browser()?.setItem(KEY, look);
    else file().writeSync(look);
    return true;
  } catch {
    return false;
  }
}
