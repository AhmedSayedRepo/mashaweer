import { colors, scheme } from '@mashaweer/mobile';
import { useEffect, useState } from 'react';
import { Animated, Easing, Platform, StyleSheet, View } from 'react-native';

const BODY = scheme === 'dark' ? require('../../assets/images/moto-body-night.png') : require('../../assets/images/moto-body.png');
const WHEEL = scheme === 'dark' ? require('../../assets/images/moto-wheel-night.png') : require('../../assets/images/moto-wheel.png');

/** The pictures' size on screen: the drawing is 72 by 46, its wheels at 14 and 56, 36 down. */
const WIDTH = 64;
const SCALE = WIDTH / 72;
const HEIGHT = 46 * SCALE;
const WHEEL_SIZE = 20 * SCALE;
/** How far behind the drawing the lines of speed reach. */
const TAIL = 28;

const native = Platform.OS !== 'web';

/** A small delivery motorcycle that rides across the foot of the side menu, the way the language reads. */
export function MenuRider({ track, rtl }: { track: number; rtl: boolean }) {
  const [ride] = useState(() => new Animated.Value(0));
  const [spin] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const loop = (value: Animated.Value, duration: number) =>
      Animated.loop(Animated.timing(value, { toValue: 1, duration, easing: Easing.linear, useNativeDriver: native }));
    const moving = [loop(ride, 3000), loop(spin, 400)];
    moving.forEach((m) => m.start());
    return () => moving.forEach((m) => m.stop());
  }, [ride, spin]);

  // In from the side the reading starts on, and out of the other.
  const way = rtl ? -1 : 1;
  const translateX = ride.interpolate({ inputRange: [0, 1], outputRange: [-WIDTH * way, (track + TAIL) * way] });
  const bob = spin.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, -1, 0] });
  // The drawing rides to the left; mirrored for a language that reads the other way, wheels and all.
  const turn = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-360deg'] });
  // Places in the drawing are from its own left, whichever side the layout starts on.
  const fromLeft = (x: number, width: number) => ({ start: rtl ? WIDTH - x - width : x });

  return (
    <View testID="menu-rider" style={s.track} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={s.road} />
      <Animated.View testID="menu-rider-moto" style={[s.moto, { transform: [{ translateX }, { scaleX: rtl ? 1 : -1 }] }]}>
        <Animated.Image source={BODY} style={[s.body, { transform: [{ translateY: bob }] }]} />
        {[14, 56].map((x) => (
          <Animated.Image key={x} source={WHEEL} style={[s.wheel, fromLeft(x * SCALE - WHEEL_SIZE / 2, WHEEL_SIZE), { transform: [{ rotate: turn }] }]} />
        ))}
        {[
          [18, 16],
          [26, 24],
          [34, 12],
        ].map(([top, width]) => (
          <View key={top} style={[s.wind, fromLeft(WIDTH + 2, width), { top, width }]} />
        ))}
      </Animated.View>
    </View>
  );
}

const faint = scheme === 'dark' ? 'rgba(255, 255, 255, 0.22)' : 'rgba(10, 86, 119, 0.2)';

const s = StyleSheet.create({
  track: { height: HEIGHT + 2, overflow: 'hidden' },
  road: { position: 'absolute', start: 12, end: 12, bottom: 0, height: 2, borderRadius: 1, backgroundColor: faint },
  moto: { position: 'absolute', start: 0, bottom: 1, width: WIDTH, height: HEIGHT },
  body: { position: 'absolute', start: 0, top: 0, width: WIDTH, height: HEIGHT },
  wheel: { position: 'absolute', top: 36 * SCALE - WHEEL_SIZE / 2, width: WHEEL_SIZE, height: WHEEL_SIZE },
  wind: {
    position: 'absolute',
    height: 2,
    borderRadius: 1,
    backgroundColor: colors.accent,
    opacity: 0.3,
  },
});
