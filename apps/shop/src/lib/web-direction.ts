// The shop app in a browser lays its Arabic screens out from the right, as on a phone. Imported before
// any screen's file, since some read the direction while they load.
import { savedLang } from '@mashaweer/mobile/src/lang';
import { Platform } from 'react-native';

const page = (globalThis as { document?: { documentElement: { dir: string; lang: string } } }).document?.documentElement;
if (Platform.OS === 'web' && page && savedLang() === 'ar') Object.assign(page, { dir: 'rtl', lang: 'ar' });
