// The shop app in a browser lays its Arabic screens out from the right, as on a phone. Imported before
// any screen's file, since some read the direction while they load.
import { savedLang } from '@mashaweer/mobile/src/lang';
import { Platform } from 'react-native';

const page = (globalThis as { document?: { documentElement: { dir: string; lang: string } } }).document?.documentElement;
if (Platform.OS === 'web' && page && savedLang() === 'ar') {
  Object.assign(page, { dir: 'rtl', lang: 'ar' });
  // Text that is digits alone takes its own direction and would drift left. Unless a style says where it
  // goes, it sits at the reading side like the words around it.
  const doc = (globalThis as unknown as { document: { createElement(tag: string): { textContent: string }; head: { appendChild(el: unknown): void } } }).document;
  const css = doc.createElement('style');
  css.textContent = "html[dir='rtl'] div[dir='auto']:not([class*='r-textAlign']) { text-align: right; }";
  doc.head.appendChild(css);
}
