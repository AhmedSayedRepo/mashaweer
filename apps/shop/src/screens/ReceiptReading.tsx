import { Icon, colors, font, fontSize, radius, space, shadow, glass } from '@mashaweer/mobile';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, StyleSheet, Text, View } from 'react-native';
import { tr } from '@mashaweer/shared';

const PAPER = { width: 64, height: 84 };
/** The printed lines of the little receipt: how far down, and how wide. */
const LINES = [
  [12, 40],
  [24, 46],
  [36, 30],
  [48, 46],
  [60, 36],
  [72, 24],
] as const;
const SWEEP_MS = 1100;
const nativeDriver = Platform.OS !== 'web';

/** A light that goes down the receipt and up again. It stands still for someone who turned motion off. */
function useSweep() {
  const [at] = useState(() => new Animated.Value(0));
  useEffect(() => {
    let loop: Animated.CompositeAnimation | undefined;
    let gone = false;
    const to = (toValue: number) => Animated.timing(at, { toValue, duration: SWEEP_MS, easing: Easing.inOut(Easing.quad), useNativeDriver: nativeDriver });
    AccessibilityInfo.isReduceMotionEnabled().then((still) => {
      if (gone || still) return;
      loop = Animated.loop(Animated.sequence([to(1), to(0)]));
      loop.start();
    });
    return () => {
      gone = true;
      loop?.stop();
    };
  }, [at]);
  return at;
}

function Scan() {
  const at = useSweep();
  return (
    <View style={styles.paper} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      {LINES.map(([top, width]) => {
        const here = top / PAPER.height;
        // Each line lights up as the light passes over it.
        const opacity = at.interpolate({ inputRange: [here - 0.2, here, here + 0.2], outputRange: [0.25, 1, 0.25], extrapolate: 'clamp' });
        return <Animated.View key={top} style={[styles.print, { top, width, opacity }]} />;
      })}
      <Animated.View style={[styles.light, { transform: [{ translateY: at.interpolate({ inputRange: [0, 1], outputRange: [0, PAPER.height - 3] }) }] }]} />
    </View>
  );
}

function Step({ label, state }: { label: string; state: 'done' | 'now' | 'next' }) {
  return (
    <View style={styles.step}>
      <Icon
        name={state === 'done' ? 'check-circle' : state === 'now' ? 'magnify' : 'circle-outline'}
        size={18}
        color={state === 'done' ? colors.success : state === 'now' ? colors.accent : colors.muted}
      />
      <Text style={[styles.stepText, state === 'now' && styles.stepNow, state === 'done' && { color: colors.success }]}>{label}</Text>
    </View>
  );
}

/** Shown while a receipt is being read. `early`: the mobile and the sum are already in. */
export function ReceiptReading({ early }: { early: boolean }) {
  return (
    <View testID="receipt-reading" style={styles.card} accessibilityLiveRegion="polite" accessibilityState={{ busy: true }}>
      <View style={styles.top}>
        <Scan />
        <View style={styles.words}>
          <Text style={styles.title}>{tr('بنقرا الريسيت')}</Text>
          <Step label={tr('الموبايل والمبلغ')} state={early ? 'done' : 'now'} />
          <Step label={tr('الاسم والعنوان')} state={early ? 'now' : 'next'} />
        </View>
      </View>
      <Text style={styles.note}>{tr('ممكن تاخد دقيقتين. مش لازم تستنى: اكتب اللي تعرفه، واللي كتبته مش هيتغير.')}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { ...glass.card, padding: space[4], gap: space[3] },
  top: { flexDirection: 'row', alignItems: 'center', gap: space[4] },
  words: { flex: 1, gap: space[2] },
  title: { fontFamily: font.semibold, fontSize: fontSize.lg, color: colors.accent },
  note: { fontFamily: font.regular, fontSize: fontSize.sm, color: colors.inkSoft },
  step: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  stepText: { fontFamily: font.regular, fontSize: fontSize.md, color: colors.muted },
  stepNow: { fontFamily: font.medium, color: colors.ink },
  paper: {
    width: PAPER.width,
    height: PAPER.height,
    backgroundColor: colors.surface,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.line,
    overflow: 'hidden',
  },
  // Printed from the right, as Arabic is.
  print: { position: 'absolute', right: 8, height: 4, borderRadius: 2, backgroundColor: colors.accent },
  light: { position: 'absolute', top: 0, left: 0, right: 0, height: 3, backgroundColor: colors.accent, opacity: 0.55 },
});
