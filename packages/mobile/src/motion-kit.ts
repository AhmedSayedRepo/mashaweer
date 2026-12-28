import { AccessibilityInfo, Animated, Easing, Platform } from 'react-native';

export const nativeDriver = Platform.OS !== 'web';
export const MOVE_MS = 450;

/** Runs `move`, or `still` for someone who turned motion off on their phone. */
export function withMotion(move: () => void, still: () => void) {
  AccessibilityInfo.isReduceMotionEnabled().then((reduced) => (reduced ? still() : move()), still);
}

export const timing = (value: Animated.Value, toValue: number, duration: number, native = nativeDriver) =>
  Animated.timing(value, { toValue, duration, easing: Easing.out(Easing.cubic), useNativeDriver: native });
