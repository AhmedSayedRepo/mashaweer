import { Icon, colors, font, fontSize, space } from '@mashaweer/mobile';
import { ratingAr, tr } from '@mashaweer/shared';
import { StyleSheet, Text, View } from 'react-native';
import type { CourierRating } from '../lib/rating';

/** The customers' rating of a courier, next to the courier's name. */
export function CourierStars({ rating }: { rating?: CourierRating }) {
  if (!rating) return null;
  return (
    <View testID={`courier-rating-${rating.order_id}`} style={styles.row}>
      <Icon name={rating.ratings ? 'star' : 'star-outline'} size={16} color={rating.ratings ? colors.warning : colors.muted} />
      <Text style={styles.text}>{tr('تقييم العملاء: {0}', ratingAr(rating.average, rating.ratings))}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space[1] },
  text: { flexShrink: 1, fontFamily: font.regular, fontSize: fontSize.sm, color: colors.inkSoft },
});
