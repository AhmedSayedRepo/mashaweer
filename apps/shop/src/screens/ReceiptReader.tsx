import { Button, ErrorText, StatusNote } from '@mashaweer/mobile';
import { type ReceiptCustomer, formatEgp } from '@mashaweer/shared';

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

/** Photographs the receipt, so that the shop doesn't write the customer and the amount again. */
export function ReceiptReader({ busy, error, found, start, address, onUse }: Props) {
  const used = !!found && (!found.address || found.address === address);
  const said = found && [
    found.credit
      ? found.credit === 'all'
        ? 'ريسيت أجل: سيبنا المبلغ فاضي، والطيار يحصّل التوصيل بس.'
        : 'الريسيت فيه أجل، ومش متأكدين إنه المبلغ كله. اكتب اللي الطيار يحصّله.'
      : found.amount
      ? found.delivery
        ? `قيمة الأوردر ${formatEgp(found.amount)}، والتوصيل ${formatEgp(found.delivery)}.`
        : `الإجمالي ${formatEgp(found.amount)}.`
      : 'المبلغ مش واضح في الصورة، اكتبه بنفسك.',
    found.address ? (used ? '' : found.address) : 'مش لاقيين عنوان العميل في الريسيت، اكتبه بنفسك.',
    found.fixed ? 'قرينا حرف أ على إنه رقم 1 وصلّحناه. راجع رقم العمارة.' : used ? 'ممكن رقم أو كلمة تتقري غلط.' : '',
  ];
  return (
    <>
      <Button
        testID="read-receipt"
        variant="secondary"
        icon="camera-outline"
        title={found ? 'صوّر ريسيت تاني' : 'صوّر الريسيت واملا العنوان والمبلغ'}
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
          title={used ? 'كتبنا اللي في الريسيت. راجعه' : 'المكتوب في الريسيت'}
        >
          {said!.filter(Boolean).join('\n')}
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
