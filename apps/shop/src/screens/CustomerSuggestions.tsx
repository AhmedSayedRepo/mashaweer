import { colors, font, fontSize, radius, space, logged } from '@mashaweer/mobile';
import { toLocalEgyptPhone } from '@mashaweer/shared';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Customer } from '../lib/customers';

/** Saved customers that match what the shop is typing; one tap fills the form. */
export function CustomerSuggestions({ matches, onPick }: { matches: Customer[]; onPick: (c: Customer) => void }) {
  if (matches.length === 0) return null;
  return (
    <View style={styles.box} testID="customer-suggestions">
      <Text style={styles.head}>عملاء محفوظين</Text>
      {matches.map((c) => (
        <Pressable
          key={c.id}
          testID={`customer-${c.phone}`}
          accessibilityRole="button"
          onPress={logged('عميل محفوظ', () => onPick(c))}
          style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.signTint }]}
        >
          <Text style={styles.name}>
            {c.name || 'من غير اسم'} · <Text style={styles.phone}>{toLocalEgyptPhone(c.phone)}</Text>
          </Text>
          {c.address ? (
            <Text style={styles.address} numberOfLines={1}>
              {c.address}
            </Text>
          ) : null}
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, overflow: 'hidden' },
  head: { fontFamily: font.semibold, fontSize: fontSize.xs, color: colors.muted, paddingHorizontal: space[3], paddingTop: space[2] },
  row: { paddingHorizontal: space[3], paddingVertical: space[2], gap: 2, borderTopWidth: 1, borderTopColor: colors.line },
  name: { fontFamily: font.semibold, fontSize: fontSize.md, color: colors.ink },
  phone: { fontFamily: font.regular, color: colors.muted },
  address: { fontFamily: font.regular, fontSize: fontSize.sm, color: colors.muted },
});
