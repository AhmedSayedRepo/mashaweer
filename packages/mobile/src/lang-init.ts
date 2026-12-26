/**
 * The first import of each app (its index.ts). Many words are read while the app's files load, so the
 * language has to be set before any of them.
 */
import { EN } from '@mashaweer/shared/src/en';
import { setWords } from '@mashaweer/shared/src/i18n';
import { File, Paths } from 'expo-file-system';
import * as Updates from 'expo-updates';
import { Platform } from 'react-native';
import { applyDirection, canPickLang, savedLang } from './lang';

const lang = canPickLang ? savedLang() : 'ar';
if (lang === 'en') setWords(EN);

const RESTART_AFTER_MS = 1500;

/** A fresh install starts left to right, so Arabic restarts once. Never twice for the same language. */
function restartOnce() {
  try {
    const tried = new File(Paths.document, 'mashaweer-direction');
    if (tried.exists && tried.textSync() === lang) return;
    tried.writeSync(lang);
  } catch {
    return;
  }
  // A moment after the start, when the first screen is up, as the update bar does.
  if (Updates.isEnabled && !__DEV__) setTimeout(() => void Updates.reloadAsync().catch(() => {}), RESTART_AFTER_MS);
}

if (canPickLang && applyDirection(lang)) restartOnce();
else if (canPickLang && Platform.OS !== 'web') {
  try {
    const tried = new File(Paths.document, 'mashaweer-direction');
    if (tried.exists) tried.delete();
  } catch {
    // Left there: the next restart for the direction waits for another language.
  }
}
