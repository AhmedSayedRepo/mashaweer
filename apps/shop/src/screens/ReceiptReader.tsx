import { Button, ErrorText, StatusNote } from '@mashaweer/mobile';
import { type ReceiptCustomer, type ReceiptDiffer, formatEgp, toLocalEgyptPhone } from '@mashaweer/shared';

type Props = {
  busy: boolean;
  error: string;
  /** What the last photo said: while busy, only the mobile and the sum. */
  found: ReceiptCustomer | null;
  /** Where the quick reading and the full one disagree. */
  differ: ReceiptDiffer;
  start: () => void;
  /** The address in the form now. */
  address: string;
  onUse: (address: string) => void;
};

/** Photographs the receipt, so that the shop doesn't write the customer and the amount again. */
export function ReceiptReader({ busy, error, found, differ, start, address, onUse }: Props) {
  // The mobile and the sum are in, and the name and address are still being read.
  const early = busy && !!found;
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
      : early
        ? ''
        : 'المبلغ مش واضح في الصورة، اكتبه بنفسك.',
    differ.amount ? `المبلغ اتقرا مرتين مختلفين: ${formatEgp(differ.amount[0])} و${formatEgp(differ.amount[1])}. كتبنا الأول، راجعه من الوصل.` : '',
    differ.phone ? `راجع الموبايل من الوصل: ${toLocalEgyptPhone(differ.phone[0])} ولا ${toLocalEgyptPhone(differ.phone[1])}؟` : '',
    early ? 'لسه بنقرا الاسم والعنوان. مش لازم تستنى: اكتبهم بنفسك لو تعرفهم.' : found.address ? (used ? '' : found.address) : 'مش لاقيين عنوان العميل في الريسيت، اكتبه بنفسك.',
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
          ممكن تاخد دقيقتين. مش لازم تستنى: اكتب اللي تعرفه، واللي كتبته مش هيتغير.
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
