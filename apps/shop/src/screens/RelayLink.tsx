import { Body, Button, ErrorText, Panel, QrCode, Screen, StatusNote } from '@mashaweer/mobile';
import { minutesAgoAr } from '@mashaweer/shared';

export type Link = { created_at: string; seen_at: string | null } | null;

type Props = {
  link: Link | undefined;
  /** The subscription is Mashaweer with Relay, and runs today. */
  paid: boolean;
  /** The address to scan with the device where Relay is, while it can be used. */
  qr: string | null;
  busy: boolean;
  error: string;
  /** Opens Relay on this phone. */
  onOpen: () => void;
  onShowQr: () => void;
  onHideQr: () => void;
  onRemove: () => void;
  onSupport: () => void;
  onBack: () => void;
  onRefresh: () => void;
};

/** Links the shop's Relay, which confirms a customer's transfer when the bank's message comes. */
export function RelayLink({ link, paid, qr, busy, error, onOpen, onShowQr, onHideQr, onRemove, onSupport, onBack, onRefresh }: Props) {
  return (
    <Screen sign={{ title: 'ربط Relay', onBack }} onRefresh={onRefresh}>
      <Panel title="تأكيد تحويلات العملاء">
        <Body>العميل بيحوّل لك إنت. اربط Relay بتاع محلك، والأوردر يتأكد لوحده أول ما رسالة البنك توصل.</Body>
      </Panel>
      <ErrorText>{error}</ErrorText>
      {link === undefined ? <Body muted>بنحمّل…</Body> : null}
      {link !== undefined && !paid ? (
        <>
          <StatusNote testID="relay-unpaid" tone="warning" title={link ? 'الربط واقف' : 'اشتراكك من غير Relay'}>
            {link ? 'اشتراكك دلوقتي من غير Relay. أول ما تجدّده مع Relay، الربط يرجع لوحده.' : 'الربط بيشتغل مع اشتراك «مشاوير مع Relay». كلّم الإدارة عشان تشترك فيه.'}
          </StatusNote>
          <Button testID="relay-support" icon="lifebuoy" title="كلّم الإدارة" onPress={onSupport} />
        </>
      ) : null}
      {link === undefined || !paid ? null : link?.seen_at ? (
        <StatusNote testID="relay-on" tone="success" title="Relay مربوط">
          آخر مرة سأل عن تحويلات: {minutesAgoAr(link.seen_at)}.
        </StatusNote>
      ) : link ? (
        <StatusNote testID="relay-waiting" tone="warning" title="مستنيين أول مراجعة من Relay">
          بتحصل خلال دقيقة.
        </StatusNote>
      ) : (
        <StatusNote testID="relay-off" tone="warning" title="من غير ربط: إنت بتأكد بإيدك">
          من «تحصيل الفلوس».
        </StatusNote>
      )}
      {link === undefined || !paid || link?.seen_at ? null : qr ? (
        <Panel title="اربط من جهاز تاني">
          <Body>افتح كاميرا الموبايل اللي داخل عليه Relay، ووجّهها على الكود.</Body>
          <QrCode value={qr} label="كود QR لربط Relay" />
          <Body muted>مرة واحدة، ولمدة 10 دقايق. هتظهر هناك صفحة «تربط مشاوير بحسابك؟».</Body>
          <Button testID="relay-hide-qr" variant="secondary" title="اخفي الكود" onPress={onHideQr} />
        </Panel>
      ) : (
        <>
          <Button testID="relay-open" icon="link-variant" title="اربط Relay" onPress={onOpen} loading={busy} />
          <Button testID="relay-show-qr" icon="qrcode" variant="secondary" title="Relay على جهاز تاني؟ اعرض QR" onPress={onShowQr} disabled={busy} />
        </>
      )}
      {link ? <Button testID="relay-remove" variant="danger" title="افصل Relay" onPress={onRemove} disabled={busy} /> : null}
    </Screen>
  );
}
