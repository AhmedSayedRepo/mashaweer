import { tr } from '@mashaweer/shared';
import { MOVE_MS, nativeDriver, timing, withMotion } from './motion-kit';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, I18nManager, Platform, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, font, fontSize, glass, radius, space } from './theme';
import { Icon, type IconName } from './ui';

/**
 * The small movements of the shop and courier apps. All are short, and someone who turned motion off
 * on their phone gets the end picture at once.
 */

/** Comes up into its place when it is first shown. */
export function SlideIn({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const [at] = useState(() => new Animated.Value(0));
  useEffect(() => {
    withMotion(
      () => timing(at, 1, 320).start(),
      () => at.setValue(1),
    );
  }, [at]);
  const translateY = at.interpolate({ inputRange: [0, 1], outputRange: [28, 0] });
  return <Animated.View style={[style, { opacity: at, transform: [{ translateY }] }]}>{children}</Animated.View>;
}

/** Rings that spread from the middle of what they sit behind, for as long as something is being waited for. */
export function PulseRings({ size, color = colors.accent, period = 1600 }: { size: number; color?: string; period?: number }) {
  const [at] = useState(() => new Animated.Value(0));
  const [moving, setMoving] = useState(false);
  useEffect(() => {
    let loop: Animated.CompositeAnimation | undefined;
    let gone = false;
    withMotion(
      () => {
        if (gone) return;
        setMoving(true);
        loop = Animated.loop(Animated.timing(at, { toValue: 1, duration: period, easing: Easing.linear, useNativeDriver: nativeDriver }));
        loop.start();
      },
      () => {},
    );
    return () => {
      gone = true;
      loop?.stop();
    };
  }, [at, period]);
  if (!moving) return null;
  const ring = (scale: Animated.AnimatedInterpolation<number>, opacity: Animated.AnimatedInterpolation<number>) => (
    <Animated.View
      pointerEvents="none"
      style={[styles.ring, { width: size, height: size, borderRadius: size / 2, borderColor: color, opacity, transform: [{ scale }] }]}
    />
  );
  // The second ring is half a turn behind the first: it jumps back where the first is half way.
  const half = [0, 0.4999, 0.5, 1];
  return (
    <>
      {ring(at.interpolate({ inputRange: [0, 1], outputRange: [1, 2] }), at.interpolate({ inputRange: [0, 1], outputRange: [0.45, 0] }))}
      {ring(at.interpolate({ inputRange: half, outputRange: [1.5, 2, 1, 1.5] }), at.interpolate({ inputRange: half, outputRange: [0.22, 0, 0.45, 0.22] }))}
    </>
  );
}

/** A tick that draws itself, from the short stroke to the long one. */
export function Tick({ size, color = colors.onSign, delay = 0 }: { size: number; color?: string; delay?: number }) {
  const [at] = useState(() => new Animated.Value(0));
  useEffect(() => {
    withMotion(
      () => Animated.sequence([Animated.delay(delay), timing(at, 1, 350, false)]).start(),
      () => at.setValue(1),
    );
  }, [at, delay]);
  return (
    <View style={{ width: size, height: size, direction: 'ltr' }}>
      <Animated.View style={{ overflow: 'hidden', width: at.interpolate({ inputRange: [0, 1], outputRange: [0, size] }) }}>
        <Icon name="check-bold" color={color} size={size} />
      </Animated.View>
    </View>
  );
}

const STEP_SIZE = 40;

/**
 * Where an order stands, on a line of three stops, with the motorcycle riding to the next one.
 * It starts on the right in Arabic. `from` makes a line that is just shown ride in from an earlier stop.
 */
export function OrderSteps({ step, from = step }: { step: 0 | 1 | 2; from?: number }) {
  const [at] = useState(() => new Animated.Value(from));
  const [arrived, setArrived] = useState(step === 2 && from === 2);
  useEffect(() => {
    let gone = false;
    const done = () => !gone && setArrived(step === 2);
    withMotion(
      () => Animated.timing(at, { toValue: step, duration: MOVE_MS, easing: Easing.inOut(Easing.cubic), useNativeDriver: false }).start(done),
      () => {
        at.setValue(step);
        done();
      },
    );
    return () => {
      gone = true;
    };
  }, [at, step]);
  const along = at.interpolate({ inputRange: [0, 2], outputRange: ['0%', '100%'] });
  const rtl = Platform.OS === 'web' ? globalThis.document?.documentElement.dir === 'rtl' : I18nManager.isRTL;
  const labels = [tr('اتقبل'), tr('استلم الأوردر'), tr('وصل للعميل')];
  return (
    <View style={styles.steps} testID="order-steps" accessible accessibilityLabel={labels[step]}>
      <View style={styles.track}>
        <View style={styles.line} />
        <Animated.View style={[styles.line, styles.done, { right: undefined, left: undefined, start: 0, width: along }]} />
        {([0, 1, 2] as const).map((i) => (
          <View key={i} style={[styles.stop, i <= step && styles.stopDone, { start: `${i * 50}%` }]} />
        ))}
        <Animated.View style={[styles.rider, { start: along }]}>
          {arrived ? (
            <Tick size={22} />
          ) : (
            // The motorcycle in the icon faces right.
            <View style={rtl ? styles.turned : undefined}>
              <Icon name="moped" color={colors.onSign} size={24} />
            </View>
          )}
        </Animated.View>
      </View>
      <View style={styles.labels}>
        {labels.map((label, i) => (
          // Aligned by the box, which mirrors itself in Arabic.
          <View key={label} style={[styles.labelBox, i === 1 && styles.middle, i === 2 && styles.last]}>
            <Text numberOfLines={1} style={[styles.label, i <= step && styles.labelDone]}>
              {label}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

/** An icon in a round seal, with rings around it while `waiting`. */
export function Seal({ icon, waiting, tick }: { icon: IconName; waiting?: boolean; tick?: boolean }) {
  return (
    <View style={styles.sealBox}>
      {waiting ? <PulseRings size={STEP_SIZE} /> : null}
      <View style={styles.seal}>{tick ? <Tick size={22} /> : <Icon name={icon} color={colors.onSign} size={22} />}</View>
    </View>
  );
}

/** A line that says something was just done, with its tick, and leaves by itself. */
export function DoneChip({ text, onGone, stay = 2200 }: { text: string; onGone: () => void; stay?: number }) {
  const gone = useRef(onGone);
  useEffect(() => {
    gone.current = onGone;
  });
  useEffect(() => {
    const timer = setTimeout(() => gone.current(), stay);
    return () => clearTimeout(timer);
  }, [stay]);
  return (
    <SlideIn>
      <View style={styles.chip} testID="done-chip">
        <View style={styles.chipSeal}>
          <Tick size={18} delay={200} />
        </View>
        <Text style={styles.chipText}>{text}</Text>
      </View>
    </SlideIn>
  );
}

const styles = StyleSheet.create({
  ring: { position: 'absolute', borderWidth: 2 },
  steps: { gap: space[1] },
  // Half the motorcycle's circle on each side, so that it stays inside at both ends.
  track: { height: 6, marginHorizontal: STEP_SIZE / 2, marginVertical: (STEP_SIZE - 6) / 2, justifyContent: 'center' },
  line: { position: 'absolute', left: 0, right: 0, height: 6, borderRadius: radius.pill, backgroundColor: colors.lineStrong },
  done: { backgroundColor: colors.sign },
  stop: { position: 'absolute', width: 16, height: 16, marginStart: -8, borderRadius: 8, borderWidth: 2, borderColor: colors.lineStrong, backgroundColor: colors.surfaceSolid },
  stopDone: { borderColor: colors.sign, backgroundColor: colors.sign },
  rider: {
    position: 'absolute',
    width: STEP_SIZE,
    height: STEP_SIZE,
    marginStart: -STEP_SIZE / 2,
    borderRadius: STEP_SIZE / 2,
    backgroundColor: colors.sign,
    alignItems: 'center',
    justifyContent: 'center',
  },
  turned: { transform: [{ scaleX: -1 }] },
  labels: { flexDirection: 'row', justifyContent: 'space-between' },
  labelBox: { flex: 1, alignItems: 'flex-start' },
  middle: { alignItems: 'center' },
  last: { alignItems: 'flex-end' },
  label: { fontFamily: font.medium, fontSize: fontSize.sm, color: colors.muted },
  labelDone: { fontFamily: font.semibold, color: colors.ink },
  sealBox: { width: STEP_SIZE, height: STEP_SIZE, alignItems: 'center', justifyContent: 'center' },
  seal: { width: STEP_SIZE, height: STEP_SIZE, borderRadius: STEP_SIZE / 2, backgroundColor: colors.sign, alignItems: 'center', justifyContent: 'center' },
  chip: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space[2], paddingVertical: space[2], paddingHorizontal: space[3], ...glass.card },
  chipSeal: { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.sign, alignItems: 'center', justifyContent: 'center' },
  chipText: { fontFamily: font.bold, fontSize: fontSize.lg, color: colors.heading },
});
