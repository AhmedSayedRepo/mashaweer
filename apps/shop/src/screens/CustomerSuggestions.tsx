import { Icon, colors, font, fontSize, logged, radius, space, shadow, glass } from '@mashaweer/mobile';
import { toLocalEgyptPhone, tr } from '@mashaweer/shared';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Customer } from '../lib/customers';

/** Saved customers that match what the shop is typing, right under the field; one tap fills the form. */
export function CustomerSuggestions({ matches, onPick }: { matches: Customer[]; onPick: (c: Customer) => void }) {
  if (matches.length === 0) return null;
  return (
    <View style={styles.box} testID="customer-suggestions">
      <View style={styles.head}>
        <Icon name="account-check" size={20} color={colors.onSign} />
        <Text style={styles.headText}>{matches.length === 1 ? tr('عميل محفوظ عندك، دوس عليه') : tr('عملاء محفوظين عندك، اختار واحد')}</Text>
      </View>
      {matches.map((c, i) => (
        <Pressable
          key={c.id}
          testID={`customer-${c.phone}`}
          accessibilityRole="button"
          onPress={logged('عميل محفوظ', () => onPick(c))}
          style={({ pressed }) => [styles.row, i > 0 && styles.line, pressed && { backgroundColor: colors.signTint }]}
        >
          <View style={styles.text}>
            <View style={styles.top}>
              <Text style={styles.name} numberOfLines={1}>
                {c.name || tr('من غير اسم')}
              </Text>
              <Text style={styles.phone}>{toLocalEgyptPhone(c.phone)}</Text>
            </View>
            {c.address ? (
              <View style={styles.where}>
                <Icon name={c.lat != null ? 'map-marker-check' : 'map-marker-outline'} size={18} color={colors.accent} />
                <Text style={styles.address} numberOfLines={2}>
                  {c.address}
                </Text>
              </View>
            ) : null}
          </View>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    borderWidth: 2,
    borderColor: colors.accent,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: colors.surfaceSolid,
    boxShadow: shadow.card,
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: space[2], ...glass.header, paddingHorizontal: space[3], paddingVertical: space[2] },
  headText: { flex: 1, fontFamily: font.semibold, fontSize: fontSize.md, color: colors.onSign },
  row: { minHeight: 64, justifyContent: 'center', paddingHorizontal: space[3], paddingVertical: space[3] },
  line: { borderTopWidth: 1, borderTopColor: colors.line },
  text: { gap: space[1] },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[3] },
  name: { flexShrink: 1, fontFamily: font.bold, fontSize: fontSize.lg, color: colors.ink },
  phone: { fontFamily: font.semibold, fontSize: fontSize.md, color: colors.accent },
  where: { flexDirection: 'row', alignItems: 'flex-start', gap: space[1] },
  address: { flex: 1, fontFamily: font.regular, fontSize: fontSize.md, color: colors.inkSoft },
});
