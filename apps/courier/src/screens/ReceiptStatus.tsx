import { StatusNote } from '@mashaweer/mobile';
import { toLocalEgyptPhone, tr } from '@mashaweer/shared';
import type { BoardOrder } from '../lib/board';
import type { ReceiptNote } from '../lib/receipt-fill';

/** What the receipt did to an order in hand, and what is still missing from it. */
export function ReceiptStatus({ order, note, label }: { order: BoardOrder; note?: ReceiptNote; label?: string }) {
  const wrote = [order.shop_wrote_address, order.shop_wrote_name, order.shop_wrote_phone && toLocalEgyptPhone(order.shop_wrote_phone)].filter(Boolean).join(' · ');
  const titled = (text: string) => (label ? `${label}: ${text}` : text);
  return (
    <>
      {order.value_unknown ? (
        <StatusNote testID={`value-unknown-${order.id}`} tone="warning" title={titled(tr('قيمة الأوردر مش مكتوبة'))}>
          {tr('صوّر الريسيت، أو اسأل المحل قبل ما تمشي.')}
        </StatusNote>
      ) : null}
      {note ? <StatusNote testID={`receipt-note-${order.id}`} tone={note.tone} title={titled(note.text)} /> : null}
      {wrote ? <StatusNote testID={`shop-wrote-${order.id}`} tone="info" title={titled(tr('المحل كان كاتب'))}>{wrote}</StatusNote> : null}
    </>
  );
}
