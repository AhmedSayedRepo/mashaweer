import { Body, Button, Columns, ErrorText, Panel, QrCode, Screen, StatusNote, useWide } from '@mashaweer/mobile';
import { minutesAgoAr, tr } from '@mashaweer/shared';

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
  const wide = useWide();
  const state = (
    <>
      <Panel title={tr('تأكيد تحويلات العملاء')}>
        <Body>{tr('العميل بيحوّل لك إنت. اربط Relay بتاع محلك، والأوردر يتأكد لوحده أول ما رسالة البنك توصل.')}</Body>
      </Panel>
      <ErrorText>{error}</ErrorText>
      {link === undefined ? <Body muted>{tr('بنحمّل…')}</Body> : null}
      {link !== undefined && !paid ? (
        <>
          <StatusNote testID="relay-unpaid" tone="warning" title={link ? tr('الربط واقف') : tr('اشتراكك من غير Relay')}>
            {link ? tr('اشتراكك دلوقتي من غير Relay. أول ما تجدّده مع Relay، الربط يرجع لوحده.') : tr('الربط بيشتغل مع اشتراك «مشاوير مع Relay». كلّم الإدارة عشان تشترك فيه.')}
          </StatusNote>
          <Button testID="relay-support" icon="lifebuoy" title={tr('كلّم الإدارة')} onPress={onSupport} />
        </>
      ) : null}
      {link === undefined || !paid ? null : link?.seen_at ? (
        <StatusNote testID="relay-on" tone="success" title={tr('Relay مربوط')}>{tr('آخر مرة سأل عن تحويلات: {0}.', minutesAgoAr(link.seen_at))}</StatusNote>
      ) : link ? (
        <StatusNote testID="relay-waiting" tone="warning" title={tr('مستنيين أول مراجعة من Relay')}>{tr('بتحصل خلال دقيقة.')}</StatusNote>
      ) : (
        <StatusNote testID="relay-off" tone="warning" title={tr('من غير ربط: إنت بتأكد بإيدك')}>{tr('من «تحصيل الفلوس».')}</StatusNote>
      )}
    </>
  );
  const actions = (
    <>
      {link === undefined || !paid || link?.seen_at ? null : qr ? (
        <Panel title={tr('اربط من جهاز تاني')}>
          <Body>{tr('افتح كاميرا الموبايل اللي داخل عليه Relay، ووجّهها على الكود.')}</Body>
          <QrCode value={qr} label={tr('كود QR لربط Relay')} />
          <Body muted>{tr('مرة واحدة، ولمدة 10 دقايق. هتظهر هناك صفحة «تربط مشاوير بحسابك؟».')}</Body>
          <Button testID="relay-hide-qr" variant="secondary" title={tr('اخفي الكود')} onPress={onHideQr} />
        </Panel>
      ) : (
        <>
          <Button testID="relay-open" icon="link-variant" title={tr('اربط Relay')} onPress={onOpen} loading={busy} />
          <Button testID="relay-show-qr" icon="qrcode" variant="secondary" title={tr('Relay على جهاز تاني؟ اعرض QR')} onPress={onShowQr} disabled={busy} />
        </>
      )}
      {link ? <Button testID="relay-remove" variant="danger" title={tr('افصل Relay')} onPress={onRemove} disabled={busy} /> : null}
    </>
  );
  return (
    <Screen sign={{ title: tr('ربط Relay'), onBack }} onRefresh={onRefresh}>
      {wide ? <Columns first={state} second={actions} /> : <>{state}{actions}</>}
    </Screen>
  );
}
