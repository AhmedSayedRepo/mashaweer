import { useEffect, useState } from 'react';
import { I18nManager, Image, Keyboard, Platform, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { HeaderSwitches } from './HeaderSwitches';
import { colors, font, fontSize, glass, radius, space } from './theme';
import { Label } from './ui';
import { tr } from '@mashaweer/shared';

export type SignInRole = 'shop' | 'courier' | 'admin';

/** Each app signs in under the picture on its own icon. */
const SIGN = {
  shop: { sub: tr('للمحلات'), tagline: tr('اطلب طيار لأوردراتك من غير مكالمات.'), glyph: require('../assets/sign-in/shop.png') },
  courier: { sub: tr('للطيارين'), tagline: tr('استلم مشاوير المحلات اللي حواليك.'), glyph: require('../assets/sign-in/courier.png') },
  admin: { sub: tr('الإدارة'), tagline: tr('تابع الأوردرات والطيارين والمحلات.'), glyph: require('../assets/sign-in/admin.png') },
} as const;

const STREETS = require('../assets/sign-in/streets.png');

function useKeyboardShown() {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setShown(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setShown(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return shown;
}

/**
 * The enamel sign over the sign-in screens, on a drawn street plan. It folds to one line when asked,
 * and by itself while the keyboard is up, so the box and its button stay in view.
 */
export function SignInHero({ role, compact }: { role: SignInRole; compact?: boolean }) {
  const keyboard = useKeyboardShown();
  const small = compact || keyboard;
  const { sub, tagline, glyph } = SIGN[role];
  return (
    <View style={styles.hero}>
      <Image source={STREETS} resizeMode="cover" style={styles.streets} />
      <SafeAreaView edges={['top']}>
        {/* Out of the way while the keyboard is up. */}
        {keyboard ? null : (
          <View style={styles.switches}>
            <HeaderSwitches />
          </View>
        )}
        <View style={[styles.sign, small && styles.signSmall]} accessibilityRole="header">
          <Image source={glyph} resizeMode="contain" style={small ? styles.glyphSmall : styles.glyph} />
          {small ? (
            <View style={styles.words}>
              <Label style={styles.wordSmall}>{tr('مشاوير')}</Label>
              <Label style={styles.subSmall}>{sub}</Label>
            </View>
          ) : (
            <>
              <Label style={styles.word}>{tr('مشاوير')}</Label>
              <View style={styles.plate}>
                <Label style={styles.plateText}>{sub}</Label>
              </View>
              <Text style={styles.tagline}>{tagline}</Text>
            </>
          )}
        </View>
      </SafeAreaView>
    </View>
  );
}

const CODE_LENGTH = 6;

/**
 * A code of six digits, a box for each. One see-through input lies over the boxes, so typing, pasting
 * and the phone filling in the code from the message work as they do in any field.
 */
export function CodeBoxes({ value, label, ...props }: TextInputProps & { value: string; label: string }) {
  const [focused, setFocused] = useState(false);
  // The digits run left to right in an Arabic screen too.
  const rtl = Platform.OS === 'web' ? globalThis.document?.documentElement.dir === 'rtl' : I18nManager.isRTL;
  const next = Math.min(value.length, CODE_LENGTH - 1);
  return (
    <View>
      <View style={[styles.codeRow, rtl && styles.codeRowRtl]} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        {Array.from({ length: CODE_LENGTH }, (_, i) => (
          <View key={i} style={[styles.box, focused && i === next && styles.boxNext]}>
            <Text style={styles.digit}>{value[i] ?? ''}</Text>
          </View>
        ))}
      </View>
      <TextInput
        accessibilityLabel={label}
        keyboardType="number-pad"
        autoComplete="one-time-code"
        textContentType="oneTimeCode"
        maxLength={CODE_LENGTH}
        caretHidden
        {...props}
        value={value}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={styles.codeInput}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  switches: { alignSelf: 'flex-end', paddingHorizontal: space[3], paddingTop: space[2] },
  hero: { ...glass.header, overflow: 'hidden' },
  streets: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, width: '100%', height: '100%' },
  sign: {
    alignItems: 'center',
    margin: space[2],
    paddingVertical: space[5],
    paddingHorizontal: space[4],
    gap: space[2],
    borderWidth: 1.5,
    borderColor: colors.signKeyline,
    borderRadius: radius.lg,
  },
  signSmall: { flexDirection: 'row', paddingVertical: space[2], gap: space[3] },
  glyph: { width: 110, height: 92 },
  glyphSmall: { width: 44, height: 40 },
  words: { alignItems: 'flex-start' },
  word: { fontFamily: font.heavy, fontSize: 44, lineHeight: 62, color: colors.onSign },
  wordSmall: { fontFamily: font.heavy, fontSize: fontSize['2xl'], lineHeight: 34, color: colors.onSign },
  subSmall: { fontFamily: font.medium, fontSize: fontSize.sm, color: colors.onSignMuted },
  plate: { backgroundColor: '#FFFFFF', borderRadius: radius.xs, paddingHorizontal: space[5], paddingVertical: 2 },
  plateText: { fontFamily: font.semibold, fontSize: fontSize.lg, color: '#0A5677' },
  tagline: { marginTop: space[2], textAlign: 'center', fontFamily: font.regular, fontSize: fontSize.lg, color: colors.onSignMuted },

  codeRow: { flexDirection: 'row', justifyContent: 'center', gap: space[2] },
  codeRowRtl: { flexDirection: 'row-reverse' },
  box: {
    flex: 1,
    maxWidth: 52,
    height: 60,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.lineStrong,
    borderRadius: radius.md,
  },
  boxNext: { borderColor: colors.accent, borderWidth: 2 },
  digit: { fontFamily: font.heavy, fontSize: 26, color: colors.ink, fontVariant: ['tabular-nums'] },
  codeInput: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, opacity: 0.01, color: 'transparent' },
});
