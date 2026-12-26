import { Icon, type IconName, colors, font, fontSize, logged, radius, space } from '@mashaweer/mobile';
import { type PlaceKind, type PlaceMatch, formatDistanceAr, tr } from '@mashaweer/shared';
import { Pressable, StyleSheet, Text, View } from 'react-native';

const ICON: Record<PlaceKind, IconName> = { street: 'road-variant', area: 'map-outline', place: 'map-marker-outline', saved: 'history' };

/** Streets and places that match the address being typed; one tap writes it and moves the map. */
export function PlaceSuggestions({ matches, onPick }: { matches: PlaceMatch[]; onPick: (p: PlaceMatch) => void }) {
  if (matches.length === 0) return null;
  return (
    <View style={styles.box} testID="place-suggestions">
      {matches.map((p, i) => {
        const title = p.name || p.address;
        const under = [p.kind === 'saved' ? tr('وصّلتله قبل كده') : p.address, tr('على بعد {0}', formatDistanceAr(p.meters))].filter(Boolean).join(' · ');
        return (
          <Pressable
            key={`${title}-${p.lat}-${p.lng}`}
            testID={`place-${i}`}
            accessibilityRole="button"
            onPress={logged('اقتراح عنوان', () => onPick(p))}
            style={({ pressed }) => [styles.row, i > 0 && styles.line, pressed && { backgroundColor: colors.signTint }]}
          >
            <Icon name={ICON[p.kind]} size={20} color={colors.muted} />
            <View style={styles.text}>
              <Text style={styles.name} numberOfLines={1}>
                {title}
              </Text>
              <Text style={styles.under} numberOfLines={1}>
                {under}
              </Text>
            </View>
          </Pressable>
        );
      })}
      <Text style={styles.credit}>{tr('الأسامي من © OpenStreetMap وOverture Maps')}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: 52, paddingHorizontal: space[3], paddingVertical: space[2] },
  line: { borderTopWidth: 1, borderTopColor: colors.line },
  text: { flex: 1, gap: 2 },
  name: { fontFamily: font.semibold, fontSize: fontSize.md, color: colors.ink },
  under: { fontFamily: font.regular, fontSize: fontSize.sm, color: colors.muted },
  credit: { fontFamily: font.regular, fontSize: fontSize.xs, color: colors.muted, paddingHorizontal: space[3], paddingVertical: space[1], borderTopWidth: 1, borderTopColor: colors.line },
});
