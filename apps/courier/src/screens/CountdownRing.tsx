import { colors, font, fontSize } from '@mashaweer/mobile';
import { StyleSheet, Text, View } from 'react-native';

const SIZE = 76;
const TICKS = 90;

/**
 * The seconds left, in a ring that empties. Drawn from short ticks turned around the middle: that
 * needs no drawing library, and right-to-left layout does not mirror a turn.
 */
export function CountdownRing({ seconds, fraction }: { seconds: number; fraction: number }) {
  return (
    <View style={styles.ring}>
      {Array.from({ length: TICKS }, (_, i) => (
        <View key={i} style={[styles.turn, { transform: [{ rotate: `${(i * 360) / TICKS}deg` }] }]}>
          <View style={[styles.tick, i < fraction * TICKS && styles.lit]} />
        </View>
      ))}
      <Text style={styles.seconds}>{seconds}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  ring: { width: SIZE, height: SIZE, borderRadius: SIZE / 2, alignItems: 'center', justifyContent: 'center' },
  turn: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center' },
  tick: { width: 3.5, height: 7, backgroundColor: 'rgba(255, 255, 255, 0.22)' },
  lit: { backgroundColor: '#7DF2B0' },
  seconds: { fontFamily: font.heavy, fontSize: fontSize.xl, color: colors.onSign },
});
