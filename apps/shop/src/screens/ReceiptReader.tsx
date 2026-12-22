import { Button, ErrorText, StatusNote } from '@mashaweer/mobile';
import type { ReceiptCustomer } from '@mashaweer/shared';

type Props = {
  busy: boolean;
  error: string;
  /** What the last photo said. */
  found: ReceiptCustomer | null;
  start: () => void;
  /** The address in the form now. */
  address: string;
  onUse: (address: string) => void;
};

/** Photographs the receipt, so that the shop doesn't write the customer's address again. */
export function ReceiptReader({ busy, error, found, start, address, onUse }: Props) {
  const used = found?.address === address;
  return (
    <>
      <Button
        testID="read-receipt"
        variant="secondary"
        icon="camera-outline"
        title={found ? 'صوّر ريسيت تاني' : 'صوّر الريسيت واملا العنوان'}
        onPress={start}
        loading={busy}
      />
      {busy ? (
        <StatusNote testID="receipt-reading" tone="info" title="بنقرا الريسيت">
          بتاخد حوالي نص دقيقة. كمّل باقي البيانات لحد ما تخلص.
        </StatusNote>
      ) : null}
      {found ? (
        <StatusNote
          testID="receipt-found"
          tone={used ? 'warning' : 'info'}
          title={used ? 'كتبنا العنوان من الريسيت. راجعه' : 'المكتوب في الريسيت'}
        >
          {used ? 'ممكن رقم أو كلمة تتقري غلط. وبعدها حط الدبوس على باب العميل.' : found.address}
        </StatusNote>
      ) : null}
      {found && !used ? (
        <Button
          testID="use-receipt-address"
          variant="quiet"
          icon="content-copy"
          title="استخدم عنوان الريسيت"
          onPress={() => onUse(found.address)}
        />
      ) : null}
      <ErrorText>{error}</ErrorText>
    </>
  );
}
