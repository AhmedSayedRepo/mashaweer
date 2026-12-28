import { Body, Columns, ErrorText, Icon, Panel, Screen, StatusNote, useWide, colors, font, fontSize, logged, space } from '@mashaweer/mobile';
import { ACCEPTS_OPTIONS, type PayMethod, acceptsAr, tr } from '@mashaweer/shared';
import { Pressable, StyleSheet, Text, View } from 'react-native';

type Props = {
  accepts: string[];
  busy: boolean;
  saved: boolean;
  error: string;
  onChoose: (accepts: PayMethod[]) => void;
  onBack: () => void;
};

/** How the shop's customers may pay. The courier picks from these at the door. */
export function PaymentMethods({ accepts, busy, saved, error, onChoose, onBack }: Props) {
  const wide = useWide();
  const choose = (
    <>
      <Panel title={tr('العميل يقدر يدفعلك بإيه؟')}>
        <View accessibilityRole="radiogroup">
          {ACCEPTS_OPTIONS.map((option, i) => {
            const key = option.join('-');
            const on = key === accepts.join('-');
            return (
              <Pressable
                key={key}
                testID={`accepts-${key}`}
                accessibilityRole="radio"
                aria-checked={on}
                disabled={busy}
                onPress={logged(`طرق الدفع: ${acceptsAr(option)}`, () => !on && onChoose(option))}
                style={[styles.row, i > 0 && styles.line, busy && { opacity: 0.6 }]}
              >
                <Icon name={on ? 'radiobox-marked' : 'radiobox-blank'} color={on ? colors.accent : colors.lineStrong} />
                <Text style={styles.label}>{acceptsAr(option)}</Text>
              </Pressable>
            );
          })}
        </View>
      </Panel>
      <ErrorText>{error}</ErrorText>
      {saved ? <StatusNote testID="accepts-saved" tone="success" title={tr('اتحفظت')} /> : null}
    </>
  );
  const explain = (
    <Body muted>{tr('الطيار بيختار منهم وهو بيسلّم. لو محفظة أو إنستاباي، بيصوّر التحويل ويوصلك تأكده. لو كاش، بياخد الفلوس ويرجّعهالك.')}</Body>
  );
  return (
    <Screen sign={{ title: tr('طرق الدفع'), onBack }}>
      {wide ? <Columns first={choose} second={<Panel title={tr('إزاي بيحصل')}>{explain}</Panel>} /> : <>{choose}{explain}</>}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: 56 },
  line: { borderTopWidth: 1, borderTopColor: colors.line },
  label: { flex: 1, fontFamily: font.semibold, fontSize: fontSize.md, color: colors.ink },
});
