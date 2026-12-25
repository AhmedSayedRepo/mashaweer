import { Body, Button, PayByTransfer, Screen, StatusNote } from '@mashaweer/mobile';
import { formatEgp, transferReasonAr, transferStanding } from '@mashaweer/shared';
import { type CourierFee, feeByTransfer, feeChecking } from '../lib/fee';

type Props = {
  fee: CourierFee | null;
  loaded: boolean;
  failed: boolean;
  onShift: boolean;
  busy: boolean;
  error: string;
  onPick: () => void;
  onBack: () => void;
  onRefresh: () => unknown;
};

/** The day's fee by transfer: send the screenshot, then wait for the bank's message or the admin. */
export function PayFee({ fee, loaded, failed, onShift, busy, error, onPick, onBack, onRefresh }: Props) {
  const standing = fee?.state ? transferStanding({ state: fee.state }) : null;
  const reason = fee?.state ? transferReasonAr({ state: fee.state, amount_egp: Number(fee.amount_egp), amount_found: fee.amount_found }) : '';
  return (
    <Screen sign={{ title: 'رسوم النهارده', onBack }} onRefresh={onRefresh}>
      {!loaded ? <Body muted>{failed ? 'مش قادرين نوصل للسيرفر. اتأكد من النت.' : 'بنحمّل…'}</Body> : null}
      {fee?.paid ? (
        <>
          <StatusNote testID="fee-paid" tone="success" title={onShift ? 'التحويل اتأكد، وورديتك بدأت' : 'رسوم النهارده متسجّلة'}>
            {onShift ? 'الأوردرات القريبة هتظهرلك.' : 'تقدر تبدأ الوردية.'}
          </StatusNote>
          <Button title="ارجع للوردية" onPress={onBack} />
        </>
      ) : null}
      {fee && !fee.paid && feeChecking(fee) ? (
        <>
          <StatusNote testID="fee-checking" tone="info" title="بنتأكد من التحويل">
            بنطابق الصورة مع رسالة البنك. أول ما يتأكد، ورديتك هتبدأ لوحدها.
          </StatusNote>
          <Body muted>لو ما اتأكدش لوحده، الإدارة هتراجعه، وهيوصلك إشعار بالنتيجة.</Body>
        </>
      ) : null}
      {fee && !fee.paid && !feeChecking(fee) ? (
        feeByTransfer(fee) ? (
          <>
            {standing === 'waiting' ? (
              <StatusNote testID="fee-review" tone="warning" title="لسه ما اتأكدش">
                الإدارة هتراجعه. لو بعتّ صورة غلط، ابعت الصح.
              </StatusNote>
            ) : null}
            {standing === 'rejected' ? (
              <StatusNote testID="fee-rejected" tone="danger" title="التحويل ما اتقبلش">
                {reason}
              </StatusNote>
            ) : null}
            <PayByTransfer amount={Number(fee.fee_egp)} number={fee.pay_number} link={fee.pay_link} busy={busy} error={error} onPick={onPick} />
          </>
        ) : (
          <StatusNote tone="info" title="الدفع من التطبيق مش متاح دلوقتي">
            {`ادفع رسوم النهارده للإدارة${Number(fee.fee_egp) > 0 ? `: ${formatEgp(Number(fee.fee_egp))}` : ''}.`}
          </StatusNote>
        )
      ) : null}
    </Screen>
  );
}
