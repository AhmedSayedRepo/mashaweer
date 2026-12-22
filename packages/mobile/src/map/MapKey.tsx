import { StyleSheet, Text, View } from 'react-native';
import { colors, font, fontSize, space } from '../theme';
import { Icon, type IconName } from '../ui';
import { MARK_COLOR } from './page';

export type MapKeyItem = readonly [keyof typeof MARK_COLOR, string];

const KEY_ICON: Record<keyof typeof MARK_COLOR, IconName> = { shop: 'storefront', customer: 'home', rider: 'moped' };

/** What the marks on the map mean. */
export function MapKey({ items }: { items: readonly MapKeyItem[] }) {
  return (
    <View style={styles.key}>
      {items.map(([k, label]) => (
        <View key={k} style={styles.item}>
          <View style={[styles.dot, { backgroundColor: MARK_COLOR[k] }]}>
            <Icon name={KEY_ICON[k]} color="#FFFFFF" size={12} />
          </View>
          <Text style={styles.text}>{label}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  key: { flexDirection: 'row', flexWrap: 'wrap', gap: space[4] },
  item: { flexDirection: 'row', alignItems: 'center', gap: space[1] },
  dot: { width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  text: { fontFamily: font.medium, fontSize: fontSize.sm, color: colors.inkSoft },
});
