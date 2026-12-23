import { Body, Button, ErrorText, Panel, Screen, StatusNote, colors, font, fontSize, radius, space } from '@mashaweer/mobile';
import { minutesAgoAr } from '@mashaweer/shared';
import { StyleSheet, Text } from 'react-native';

export type Link = { created_at: string; seen_at: string | null } | null;

type Props = {
  link: Link | undefined;
  /** The line to paste in Relay, shown only right after it was made. */
  code: string | null;
  busy: boolean;
  error: string;
  onMake: () => void;
  onShare: () => void;
  onRemove: () => void;
  onBack: () => void;
  onRefresh: () => void;
};

/** Links the shop's Relay, which confirms a customer's transfer when the bank's message comes. */
export function RelayLink({ link, code, busy, error, onMake, onShare, onRemove, onBack, onRefresh }: Props) {
  return (
    <Screen sign={{ title: 'ربط Relay', onBack }} onRefresh={onRefresh}>
      <Panel title="بيعمل إيه؟">
        <Body>العميل حوّل بإنستاباي أو محفظة؟ الطيار بيصوّر التحويل، وRelay بيدوّر على رسالة البنك بنفس المبلغ. لو لقاها، الأوردر بيتأكد لوحده من غير ما تدوس حاجة.</Body>
        <Body muted>من غير Relay، هتأكد التحويلات بنفسك من «تحصيل الفلوس».</Body>
      </Panel>
      <ErrorText>{error}</ErrorText>
      {link === undefined ? <Body muted>بنحمّل…</Body> : null}
      {link?.seen_at ? (
        <StatusNote testID="relay-on" tone="success" title="Relay مربوط">
          آخر مرة سأل عن تحويلات: {minutesAgoAr(link.seen_at)}.
        </StatusNote>
      ) : link ? (
        <StatusNote testID="relay-waiting" tone="warning" title="مستنيين أول اتصال من Relay">
          حط كود الربط في إعدادات Relay.
        </StatusNote>
      ) : null}
      {code ? (
        <Panel title="كود الربط">
          <Text testID="relay-code" selectable style={styles.code}>
            {code}
          </Text>
          <Body muted>الكود بيظهر مرة واحدة. متديهوش لحد: اللي معاه الكود يقدر يأكد تحويلات محلك.</Body>
          <Button testID="relay-share" icon="share-variant" title="ابعته لنفسك" onPress={onShare} />
        </Panel>
      ) : null}
      {link !== undefined && !code ? <Button testID="relay-make" icon="link-variant" variant={link ? 'secondary' : 'primary'} title={link ? 'اعمل كود جديد' : 'اعمل كود الربط'} onPress={onMake} loading={busy} /> : null}
      {link ? <Button testID="relay-remove" variant="danger" title="افصل Relay" onPress={onRemove} disabled={busy} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  code: { fontFamily: font.regular, fontSize: fontSize.sm, color: colors.ink, writingDirection: 'ltr', backgroundColor: colors.ground, borderRadius: radius.md, padding: space[3] },
});
