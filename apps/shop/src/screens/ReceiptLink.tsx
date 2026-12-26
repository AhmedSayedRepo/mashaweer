import { Icon, Label, Receipt, colors, font, fontSize, logged, space } from '@mashaweer/mobile';
import { Pressable, StyleSheet } from 'react-native';
import { tr } from '@mashaweer/shared';

/** Opens the photo that the courier took of the order's receipt. */
export function ReceiptLink({ orderId }: { orderId: string }) {
  return (
    <Receipt orderId={orderId}>
      {(open) => (
        <Pressable testID={`receipt-${orderId}`} accessibilityRole="button" onPress={logged('صورة الريسيت', open)} hitSlop={8} style={styles.link}>
          <Icon name="receipt-text-outline" size={20} />
          <Label style={styles.text}>{tr('صورة الريسيت')}</Label>
        </Pressable>
      )}
    </Receipt>
  );
}

const styles = StyleSheet.create({
  link: { flexDirection: 'row', alignItems: 'center', gap: space[1], minHeight: 44, alignSelf: 'flex-start' },
  text: { fontFamily: font.semibold, fontSize: fontSize.sm, color: colors.accent },
});
