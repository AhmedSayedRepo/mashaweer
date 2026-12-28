import { OrderSteps, colors, font, fontSize, glass, radius, space } from '@mashaweer/mobile';
import { tr } from '@mashaweer/shared';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';

/** How long the delivered order stays before it folds away. */
const STAY_MS = 2400;

/** An order that was just delivered: the motorcycle reaches the last stop, then the card leaves. */
export function DeliveredCard({ id, address, onGone }: { id: string; address: string; onGone: (id: string) => void }) {
  const [left] = useState(() => new Animated.Value(1));
  const [height, setHeight] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const gone = useRef(onGone);
  useEffect(() => {
    gone.current = onGone;
  });
  useEffect(() => {
    const timer = setTimeout(() => setLeaving(true), STAY_MS);
    return () => clearTimeout(timer);
  }, []);
  useEffect(() => {
    if (!leaving) return;
    Animated.timing(left, { toValue: 0, duration: 350, easing: Easing.inOut(Easing.cubic), useNativeDriver: false }).start(() => gone.current(id));
  }, [leaving, left, id]);
  return (
    <Animated.View style={leaving && height ? { height: left.interpolate({ inputRange: [0, 1], outputRange: [0, height] }), opacity: left, overflow: 'hidden' } : null}>
      <View testID={`delivered-${id}`} style={styles.card} onLayout={(e) => !leaving && setHeight(e.nativeEvent.layout.height)}>
        <Text style={styles.title}>{tr('الأوردر وصل للعميل')}</Text>
        <OrderSteps step={2} from={1} />
        <Text style={styles.address} numberOfLines={1}>
          {address}
        </Text>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: { ...glass.card, borderRadius: radius.lg, padding: space[4], gap: space[2] },
  title: { fontFamily: font.bold, fontSize: fontSize.lg, lineHeight: 26, color: colors.heading },
  address: { fontFamily: font.regular, fontSize: fontSize.sm, color: colors.muted },
});
