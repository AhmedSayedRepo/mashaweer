import { useState } from 'react';
import { Appearance, Platform, Pressable, StyleSheet, View } from 'react-native';
import { logged } from './log';
import { saveLook, savedLook, type Look } from './look';
import { colors, font, fontSize, glass, radius, scheme, schemeNow, shadow, space, touch } from './theme';
import { Body, Label, Panel } from './ui';
import { restartOnRequest } from './updates';

const OPTIONS: { value: Look; label: string }[] = [
  { value: 'auto', label: 'تلقائي' },
  { value: 'light', label: 'فاتح' },
  { value: 'dark', label: 'غامق' },
];
/** Android puts the new dark mode on a moment after it is asked. A restart before that would read the old one. */
const APPLY_MS = 500;

/** Light, dark or automatic, kept on this phone. */
export function LookChoice() {
  const [picked, setPicked] = useState(savedLook);
  const [note, setNote] = useState<'applying' | 'later' | 'failed' | null>(null);

  // What was picked isn't what the app is wearing: it couldn't be started again yet.
  const waiting = schemeNow() !== scheme;

  async function pick(look: Look) {
    // Pressing the one already picked tries again while the app still wears the other look.
    if (look === picked && schemeNow() === scheme) return;
    if (!saveLook(look)) return setNote('failed');
    setPicked(look);
    setNote('applying');
    if (Platform.OS !== 'web') {
      Appearance.setColorScheme?.(look === 'auto' ? 'unspecified' : look);
      await new Promise((done) => setTimeout(done, APPLY_MS));
    }
    // After a fixed pick, what automatic comes to is only known once the app is started again.
    if (look !== 'auto' && schemeNow() === scheme) return setNote(null);
    if (Platform.OS === 'web') return (globalThis as unknown as { location: { reload(): void } }).location.reload();
    // At once, also in the middle of a shift: closing the app does not restart it while the location is
    // being sent, so waiting for that would leave the old look on all shift.
    if (!(await restartOnRequest())) setNote('later');
  }

  return (
    <Panel title="شكل التطبيق">
      <View style={styles.row} accessibilityRole="radiogroup">
        {OPTIONS.map((o) => (
          <Pressable
            key={o.value}
            testID={`look-${o.value}`}
            accessibilityRole="radio"
            aria-checked={picked === o.value}
            onPress={logged(`الشكل: ${o.label}`, () => void pick(o.value))}
            style={({ pressed }) => [styles.option, picked === o.value && styles.on, pressed && { opacity: 0.8 }]}
          >
            <Label style={[styles.text, picked === o.value && styles.textOn]}>{o.label}</Label>
          </Pressable>
        ))}
      </View>
      <Body muted testID="look-note">
        {note === 'failed'
          ? 'ما اتحفظش. جرّب تاني.'
          : note === 'later' || (waiting && note !== 'applying')
            ? 'لسه ما اتغيّرش. دوس على اختيارك تاني.'
            : picked === 'auto'
              ? 'غامق من 7 بالليل لـ 6 الصبح، أو لما الموبايل يبقى على الوضع الغامق.'
              : 'التطبيق بيفتح تاني لوحده عشان يغيّر شكله.'}
      </Body>
    </Panel>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space[2] },
  option: {
    flex: 1,
    minHeight: touch,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.signTint,
    boxShadow: shadow.card,
  },
  on: { ...glass.button },
  text: { alignSelf: 'stretch', textAlign: 'center', fontFamily: font.semibold, fontSize: fontSize.md, color: colors.accent },
  textOn: { color: colors.onSign, fontFamily: font.bold },
});
