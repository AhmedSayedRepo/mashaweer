import { currentLang, tr, type Lang } from '@mashaweer/shared';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useState } from 'react';
import { Appearance, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { applyDirection, canPickLang, saveLang } from './lang';
import { logged } from './log';
import { saveLook, savedLook, type Look } from './look';
import { colors, font, radius, scheme, schemeNow, space } from './theme';
import { restartOnRequest } from './updates';

const LOOKS = [
  { value: 'auto', label: tr('تلقائي'), icon: 'theme-light-dark' },
  { value: 'dark', label: tr('غامق'), icon: 'weather-night' },
  { value: 'light', label: tr('فاتح'), icon: 'white-balance-sunny' },
] as const;
const LANGS = [
  { value: 'ar', label: 'العربية', text: 'ع' },
  { value: 'en', label: 'English', text: 'EN' },
] as const;
/** Android puts the new dark mode on a moment after it is asked. A restart before that would read the old one. */
const APPLY_MS = 500;

const reloadPage = () => (globalThis as unknown as { location: { reload(): void } }).location.reload();

/**
 * The two switches on the bar: automatic, dark or light, and Arabic or English. Both are kept on this
 * phone, and the app opens again by itself to put them on.
 */
export function HeaderSwitches() {
  const [look, setLook] = useState(savedLook);
  const lang = currentLang();

  async function pickLook(next: Look) {
    // Pressing the one already picked tries again while the app still wears the other look.
    if (next === look && schemeNow() === scheme) return;
    if (!saveLook(next)) return;
    setLook(next);
    if (Platform.OS !== 'web') {
      Appearance.setColorScheme?.(next === 'auto' ? 'unspecified' : next);
      await new Promise((done) => setTimeout(done, APPLY_MS));
    }
    // After a fixed pick, what automatic comes to is only known once the app is started again.
    if (next !== 'auto' && schemeNow() === scheme) return;
    if (Platform.OS === 'web') return reloadPage();
    // At once, also in the middle of a shift: closing the app does not restart it while the location is
    // being sent, so waiting for that would leave the old look on all shift.
    await restartOnRequest();
  }

  async function pickLang(next: Lang) {
    if (next === lang || !saveLang(next)) return;
    if (Platform.OS === 'web') return reloadPage();
    applyDirection(next);
    await restartOnRequest();
  }

  return (
    <View style={styles.row}>
      <View style={styles.track} accessibilityRole="radiogroup">
        {LOOKS.map((o) => (
          <Pressable
            key={o.value}
            testID={`look-${o.value}`}
            accessibilityRole="radio"
            accessibilityLabel={o.label}
            aria-checked={look === o.value}
            hitSlop={{ top: 8, bottom: 8 }}
            onPress={logged(`الشكل: ${o.value}`, () => void pickLook(o.value))}
            style={[styles.segment, look === o.value && styles.on]}
          >
            <MaterialCommunityIcons name={o.icon} size={16} color={look === o.value ? ON_TEXT : colors.onSignMuted} />
          </Pressable>
        ))}
      </View>
      {canPickLang ? (
        <View style={styles.track} accessibilityRole="radiogroup">
          {LANGS.map((o) => (
            <Pressable
              key={o.value}
              testID={`lang-${o.value}`}
              accessibilityRole="radio"
              accessibilityLabel={o.label}
              aria-checked={lang === o.value}
              hitSlop={{ top: 8, bottom: 8 }}
              onPress={logged(`اللغة: ${o.value}`, () => void pickLang(o.value))}
              style={[styles.segment, lang === o.value && styles.on]}
            >
              <Text allowFontScaling={false} style={[styles.langText, lang === o.value && { color: ON_TEXT }]}>
                {o.text}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

/** Petrol on the white of the picked one, by day and by night. */
const ON_TEXT = '#073F58';

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space[1] },
  track: { flexDirection: 'row', padding: 3, borderRadius: radius.pill, backgroundColor: 'rgba(0, 20, 30, 0.28)' },
  segment: { width: 28, height: 28, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  on: { backgroundColor: '#FFFFFF' },
  langText: { fontFamily: font.bold, fontSize: 12, color: colors.onSignMuted },
});
