import { Body, Button, ErrorText, Panel, Screen, StatusNote, colors, font, fontSize, radius, space } from '@mashaweer/mobile';
import { minutesAgoAr } from '@mashaweer/shared';
import { StyleSheet, Text } from 'react-native';

export type Link = { created_at: string; seen_at: string | null } | null;

type Props = {
  link: Link | undefined;
  /** The subscription is Mashaweer with Relay, and runs today. */
  paid: boolean;
  /** The line to paste in Relay, shown only right after it was made. */
  code: string | null;
  busy: boolean;
  error: string;
  onMake: () => void;
  onShare: () => void;
  onRemove: () => void;
  onSupport: () => void;
  onBack: () => void;
  onRefresh: () => void;
};

/** Links the shop's Relay, which confirms a customer's transfer when the bank's message comes. */
export function RelayLink({ link, paid, code, busy, error, onMake, onShare, onRemove, onSupport, onBack, onRefresh }: Props) {
  return (
    <Screen sign={{ title: 'ربط Relay', onBack }} onRefresh={onRefresh}>
      <Panel title="بيعمل إيه؟">
        <Body>العميل حوّل بإنستاباي أو محفظة؟ الطيار بيصوّر التحويل، وRelay بيدوّر على رسالة البنك بنفس المبلغ. لو لقاها، الأوردر بيتأكد لوحده من غير ما تدوس حاجة.</Body>
        <Body muted>من غير Relay، هتأكد التحويلات بنفسك من «تحصيل الفلوس».</Body>
      </Panel>
      <ErrorText>{error}</ErrorText>
      {link === undefined ? <Body muted>بنحمّل…</Body> : null}
      {link !== undefined && !paid ? (
        <>
          <StatusNote testID="relay-unpaid" tone="warning" title={link ? 'الربط واقف' : 'اشتراكك من غير Relay'}>
            {link ? 'اشتراكك دلوقتي من غير Relay. أول ما تجدّده مع Relay، الربط يرجع لوحده بنفس الكود.' : 'الربط بيشتغل مع اشتراك «مشاوير مع Relay». كلّم الإدارة عشان تشترك فيه.'}
          </StatusNote>
          <Button testID="relay-support" icon="lifebuoy" title="كلّم الإدارة" onPress={onSupport} />
        </>
      ) : null}
      {!paid ? null : link?.seen_at ? (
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
      {link !== undefined && paid && !code ? <Button testID="relay-make" icon="link-variant" variant={link ? 'secondary' : 'primary'} title={link ? 'اعمل كود جديد' : 'اعمل كود الربط'} onPress={onMake} loading={busy} /> : null}
      {link ? <Button testID="relay-remove" variant="danger" title="افصل Relay" onPress={onRemove} disabled={busy} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  code: { fontFamily: font.regular, fontSize: fontSize.sm, color: colors.ink, writingDirection: 'ltr', backgroundColor: colors.ground, borderRadius: radius.md, padding: space[3] },
});
