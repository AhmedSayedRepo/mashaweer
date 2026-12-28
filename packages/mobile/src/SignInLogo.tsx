import { useEffect, useState } from 'react';
import { Animated, Easing, I18nManager, Platform, StyleSheet, View, type ImageSourcePropType } from 'react-native';
import { motion, points } from './logo-motion';

export type LogoRole = 'shop' | 'courier' | 'admin';

/** The room for the picture: large on the first step, small while typing and on the code step. */
const FULL = { width: 110, height: 92 };
const SMALL = { width: 44, height: 40 };

/** Each picture's own size. Its parts are files of that same size, so they lie on one another as drawn. */
const DRAWN = { shop: { width: 406, height: 371 }, courier: { width: 483, height: 381 }, admin: { width: 406, height: 438 } };

const PARTS = {
  awning: require('../assets/sign-in/shop-awning.png'),
  front: require('../assets/sign-in/shop-front.png'),
  body: require('../assets/sign-in/courier-body.png'),
  box: require('../assets/sign-in/courier-box.png'),
  spokes: require('../assets/sign-in/courier-spokes.png'),
  pole: require('../assets/sign-in/admin-pole.png'),
  top: require('../assets/sign-in/admin-top.png'),
  bottom: require('../assets/sign-in/admin-bottom.png'),
};

const native = Platform.OS !== 'web';

/** Goes from 0 to 1 again and again, every `ms`. */
function useLoop(ms: number) {
  const [value] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(value, { toValue: 1, duration: ms, easing: Easing.linear, useNativeDriver: native }));
    loop.start();
    return () => loop.stop();
  }, [value, ms]);
  return value;
}

type Size = { width: number; height: number };
/** `size` is the picture on screen, `k` how far it moves next to the large one. */
type PictureProps = { size: Size; k: number; small: boolean };

const Part = ({ source, size }: { source: ImageSourcePropType; size: Size }) => <Animated.Image source={source} style={[styles.part, size]} />;

function Shop({ size, k }: PictureProps) {
  const round = useLoop(motion.shop.hop.ms);
  const hop = round.interpolate(points(motion.shop.hop, (v) => v * k));
  const squash = round.interpolate(points(motion.shop.squash));
  const flap = round.interpolate(points(motion.shop.flap));
  return (
    <Animated.View testID="sign-in-logo-move" style={[size, styles.fromGround, { transform: [{ translateY: hop }, { scaleY: squash }] }]}>
      <Part source={PARTS.front} size={size} />
      <Animated.View style={[styles.part, size, styles.fromRoof, { transform: [{ scaleY: flap }] }]}>
        <Part source={PARTS.awning} size={size} />
      </Animated.View>
    </Animated.View>
  );
}

/** Where the two wheels' centres are in the courier picture, from its left. */
const WHEELS = [77, 406];
const AXLE = 305;
/** The lines of wind: how far down, how long, and how late after the first. */
const WIND = [
  { top: 20, width: 20, late: 0 },
  { top: 40, width: 28, late: 0.45 },
  { top: 58, width: 16, late: 0.75 },
];
/** The road under the wheels: dashes this long, this far from one another. */
const DASH = 18;
const DASH_STEP = 34;
const ROAD = 160;

function Courier({ size, k, small }: PictureProps) {
  const bob = useLoop(motion.courier.bob.ms);
  const box = useLoop(motion.courier.box.ms);
  const spin = useLoop(500);
  const road = useLoop(262);
  const fit = size.width / DRAWN.courier.width;
  // Places in the drawing are from its own left, whichever side the layout starts on.
  const rtl = Platform.OS === 'web' ? globalThis.document?.documentElement.dir === 'rtl' : I18nManager.isRTL;
  const fromLeft = (x: number, width: number) => ({ start: rtl ? size.width - x - width : x });
  const wheel = 100 * fit;
  const turn = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-360deg'] });
  return (
    <View style={size}>
      <Animated.View style={[styles.part, size, { transform: [{ translateY: bob.interpolate(points(motion.courier.bob, (v) => v * k)) }] }]}>
        <Part source={PARTS.body} size={size} />
        {WHEELS.map((x) => (
          <Animated.Image
            key={x}
            testID="sign-in-logo-wheel"
            source={PARTS.spokes}
            style={[styles.wheel, fromLeft(x * fit - wheel / 2, wheel), { top: AXLE * fit - wheel / 2, width: wheel, height: wheel, transform: [{ rotate: turn }] }]}
          />
        ))}
      </Animated.View>
      <Animated.View testID="sign-in-logo-move" style={[styles.part, size, { transform: [{ translateY: box.interpolate(points(motion.courier.box, (v) => v * k)) }] }]}>
        <Part source={PARTS.box} size={size} />
      </Animated.View>
      {/* Beside the picture there is room for these only on the large sign. */}
      {small ? null : (
        <>
          {WIND.map((w) => (
            <Wind key={w.top} late={w.late} style={[{ top: w.top, width: w.width }, fromLeft(size.width + 6, w.width)]} />
          ))}
          <View style={[styles.road, fromLeft((size.width - ROAD) / 2, ROAD), { top: size.height + 3 }]}>
            {Array.from({ length: Math.ceil(ROAD / DASH_STEP) + 2 }, (_, i) => (
              <Animated.View
                key={i}
                style={[styles.dash, { start: (i - 1) * DASH_STEP, transform: [{ translateX: road.interpolate({ inputRange: [0, 1], outputRange: [0, DASH_STEP] }) }] }]}
              />
            ))}
          </View>
        </>
      )}
    </View>
  );
}

function Wind({ late, style }: { late: number; style: object }) {
  const wind = motion.courier.wind(late);
  const round = useLoop(wind.ms);
  const translateX = round.interpolate(points(wind, (v) => v * 22));
  const opacity = round.interpolate(points(wind, (v) => 0.6 * (1 - v)));
  return <Animated.View style={[styles.wind, style, { opacity, transform: [{ translateX }] }]} />;
}

function Admin({ size, k }: PictureProps) {
  const round = useLoop(motion.admin.nudge.ms);
  const left = round.interpolate(points(motion.admin.nudge, (v) => -v * k));
  const right = round.interpolate(points(motion.admin.nudge, (v) => v * k));
  return (
    <View style={size}>
      <Part source={PARTS.pole} size={size} />
      <Animated.View testID="sign-in-logo-move" style={[styles.part, size, { transform: [{ translateX: left }] }]}>
        <Part source={PARTS.top} size={size} />
      </Animated.View>
      <Animated.View style={[styles.part, size, { transform: [{ translateX: right }] }]}>
        <Part source={PARTS.bottom} size={size} />
      </Animated.View>
    </View>
  );
}

const PICTURES = { shop: Shop, courier: Courier, admin: Admin };

/** The app's picture on its sign-in screen, moving. */
export function SignInLogo({ role, small }: { role: LogoRole; small: boolean }) {
  const room = small ? SMALL : FULL;
  const drawn = DRAWN[role];
  const fit = Math.min(room.width / drawn.width, room.height / drawn.height);
  const size = { width: drawn.width * fit, height: drawn.height * fit };
  const k = fit / Math.min(FULL.width / drawn.width, FULL.height / drawn.height);
  const Picture = PICTURES[role];
  return (
    <View testID="sign-in-logo" style={[room, styles.room]} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Picture size={size} k={k} small={small} />
    </View>
  );
}

const styles = StyleSheet.create({
  room: { alignItems: 'center', justifyContent: 'center' },
  part: { position: 'absolute', top: 0, left: 0 },
  fromGround: { transformOrigin: 'bottom' },
  fromRoof: { transformOrigin: 'top' },
  wheel: { position: 'absolute' },
  wind: { position: 'absolute', height: 2.5, borderRadius: 1.25, backgroundColor: '#FFFFFF' },
  road: { position: 'absolute', width: ROAD, height: 2, overflow: 'hidden' },
  dash: { position: 'absolute', top: 0, width: DASH, height: 2, borderRadius: 1, backgroundColor: 'rgba(255, 255, 255, 0.45)' },
});
