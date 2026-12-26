import { Body, Button, PayByTransfer, Screen, StatusNote, formatDate } from '@mashaweer/mobile';
import { cairoToday, subscriptionPlanAr, transferReasonAr, transferStanding, tr } from '@mashaweer/shared';
import { type ShopFee, feeByTransfer, feeChecking } from '../lib/fee';

type Props = {
  fee: ShopFee | null;
  loaded: boolean;
  failed: boolean;
  busy: boolean;
  error: string;
  /** A screenshot was confirmed while this screen was open. */
  renewed: boolean;
  onPick: () => void;
  onBack: () => void;
  onRefresh: () => unknown;
};

/** The shop's month by transfer: send the screenshot, then wait for the bank's message or the admin. */
export function PayFee({ fee, loaded, failed, busy, error, renewed, onPick, onBack, onRefresh }: Props) {
  const standing = fee?.state ? transferStanding({ state: fee.state }) : null;
  const reason = fee?.state ? transferReasonAr({ state: fee.state, amount_egp: Number(fee.amount_egp), amount_found: fee.amount_found }) : '';
  return (
    <Screen sign={{ title: tr('تجديد الاشتراك'), onBack }} onRefresh={onRefresh}>
      {!loaded ? <Body muted>{failed ? tr('مش قادرين نوصل للسيرفر. اتأكد من النت.') : tr('بنحمّل…')}</Body> : null}
      {renewed ? (
        <>
          <StatusNote testID="fee-paid" tone="success" title={tr('التحويل اتأكد، واشتراكك اتجدد')}>
            {fee?.ends_on ? tr('ساري لحد {0}.', formatDate(fee.ends_on)) : null}
          </StatusNote>
          <Button title={tr('تمام')} onPress={onBack} />
        </>
      ) : null}
      {fee && !renewed && feeChecking(fee) ? (
        <>
          <StatusNote testID="fee-checking" tone="info" title={tr('بنتأكد من التحويل')}>{tr('بنطابق الصورة مع رسالة البنك. أول ما يتأكد، اشتراكك هيتجدد لوحده.')}</StatusNote>
          <Body muted>{tr('لو ما اتأكدش لوحده، الإدارة هتراجعه، وهيوصلك إشعار بالنتيجة.')}</Body>
        </>
      ) : null}
      {fee && !renewed && !feeChecking(fee) ? (
        feeByTransfer(fee) ? (
          <>
            {standing === 'waiting' ? (
              <StatusNote testID="fee-review" tone="warning" title={tr('لسه ما اتأكدش')}>{tr('الإدارة هتراجعه. لو بعتّ صورة غلط، ابعت الصح.')}</StatusNote>
            ) : null}
            {standing === 'rejected' ? (
              <StatusNote testID="fee-rejected" tone="danger" title={tr('التحويل ما اتقبلش')}>
                {reason}
              </StatusNote>
            ) : null}
            <Body muted>{tr('{0}، شهر من {1}.', subscriptionPlanAr(fee.with_relay), fee.ends_on && fee.ends_on >= cairoToday() ? tr('بعد {0}', formatDate(fee.ends_on)) : tr('النهارده'))}</Body>
            <PayByTransfer amount={Number(fee.fee_egp)} number={fee.pay_number} link={fee.pay_link} busy={busy} error={error} onPick={onPick} />
          </>
        ) : (
          <StatusNote tone="info" title={tr('الدفع من التطبيق مش متاح لمحلك دلوقتي')}>{tr('كلّم الإدارة عشان تجدّد.')}</StatusNote>
        )
      ) : null}
    </Screen>
  );
}
