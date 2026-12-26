import { Body, Button, ErrorText, StatusNote } from '@mashaweer/mobile';
import { type ReceiptCustomer, type ReceiptDiffer, formatEgp, toLocalEgyptPhone, tr } from '@mashaweer/shared';
import { ReceiptReading } from './ReceiptReading';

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
        ? tr('ريسيت أجل: سيبنا المبلغ فاضي، والطيار يحصّل التوصيل بس.')
        : tr('الريسيت فيه أجل، ومش متأكدين إنه المبلغ كله. اكتب اللي الطيار يحصّله.')
      : found.amount
      ? found.delivery
        ? tr('قيمة الأوردر {0}، والتوصيل {1}.', formatEgp(found.amount), formatEgp(found.delivery))
        : tr('الإجمالي {0}.', formatEgp(found.amount))
      : early
        ? ''
        : tr('المبلغ مش واضح في الصورة، اكتبه بنفسك.'),
    differ.amount ? tr('المبلغ اتقرا مرتين مختلفين: {0} و{1}. كتبنا الأول، راجعه من الوصل.', formatEgp(differ.amount[0]), formatEgp(differ.amount[1])) : '',
    differ.phone ? tr('راجع الموبايل من الوصل: {0} ولا {1}؟', toLocalEgyptPhone(differ.phone[0]), toLocalEgyptPhone(differ.phone[1])) : '',
    early ? tr('لسه بنقرا الاسم والعنوان. مش لازم تستنى: اكتبهم بنفسك لو تعرفهم.') : found.address ? (used ? '' : found.address) : tr('مش لاقيين عنوان العميل في الريسيت، اكتبه بنفسك.'),
    found.fixed ? tr('قرينا حرف أ على إنه رقم 1 وصلّحناه. راجع رقم العمارة.') : used ? tr('ممكن رقم أو كلمة تتقري غلط.') : '',
  ];
  return (
    <>
      {busy ? (
        <ReceiptReading early={early} />
      ) : (
        <>
          <Button testID="read-receipt" variant="secondary" icon="camera-outline" title={found ? tr('صوّر ريسيت تاني') : tr('صوّر الريسيت')} onPress={start} />
          {found ? null : <Body muted>{tr('العنوان والمبلغ هيتكتبوا من الصورة.')}</Body>}
        </>
      )}
      {found ? (
        <StatusNote
          testID="receipt-found"
          tone={used ? 'warning' : 'info'}
          title={used ? tr('كتبنا اللي في الريسيت. راجعه') : tr('المكتوب في الريسيت')}
        >
          {said!.filter(Boolean).join('\n')}
        </StatusNote>
      ) : null}
      {found && !used ? (
        <Button
          testID="use-receipt-address"
          variant="quiet"
          icon="content-copy"
          title={tr('استخدم عنوان الريسيت')}
          onPress={() => onUse(found.address)}
        />
      ) : null}
      <ErrorText>{error}</ErrorText>
    </>
  );
}
