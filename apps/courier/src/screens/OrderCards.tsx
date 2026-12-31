import { Action, Actions, Body, Button, CodeBoxes, DoneChip, ErrorText, Icon, InfoRow, Money, Panel, Route, StatusNote, colors, font, fontSize, glass, logged, radius, space, useHoldUpdate, shadow } from '@mashaweer/mobile';
import { ORDER_STATUS_AR, PAID_BY_AR, type PayMethod, areaText, formatDistanceAr, formatEgp, latinDigits, minutesAgoAr, paidByTransfer, payChoices, splitOrderNote, toLocalEgyptPhone, tr } from '@mashaweer/shared';
import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { BoardOrder } from '../lib/board';
import type { OrderPayment } from '../lib/cash';
import { openPickupMap, wantsPickupMap } from '../lib/pickup';
import type { ReceiptNote } from '../lib/receipt-fill';
import { ReceiptStatus } from './ReceiptStatus';
import { OrderMap } from './OrderMap';

/** One open order in the zone: where to pick up, how far, which area it goes to, what it pays. */
export function OpenOrderCard({ order, onAccept, busy }: { order: BoardOrder; onAccept: () => void; busy: boolean }) {
  const distance = formatDistanceAr(order.distance_m);
  const { note } = splitOrderNote(order.note);
  return (
    <Panel title={order.shop_name} aside={<Money>{formatEgp(order.delivery_fee_egp)}</Money>}>
      {order.offer_until ? (
        <StatusNote testID="offer" tone="success" title={tr('الأوردر ده ليك الأول')}>{tr('إنت أقرب طيار. اقبله قبل ما يروح لغيرك.')}</StatusNote>
      ) : null}
      <Route
        from={{ label: distance ? tr('استلم من · على بعد {0}', distance) : tr('استلم من'), place: order.shop_address || tr('المحل') }}
        to={{ label: tr('وصّل لـ'), place: areaText(order.dropoff_address) }}
      />
      {Number(order.order_value_egp) > 0 ? <InfoRow label={tr('هتحصّل')}>{formatEgp(order.order_value_egp)}</InfoRow> : null}
      {note ? <InfoRow label={tr('ملاحظة المحل')}>{note}</InfoRow> : null}
      <Text style={styles.meta}>{tr('اتطلب {0}', minutesAgoAr(order.requested_at))}</Text>
      <Button testID={`accept-${order.id}`} icon="check" title={tr('اقبل الأوردر')} onPress={onAccept} loading={busy} />
    </Panel>
  );
}

type ActiveProps = {
  order: BoardOrder;
  /** Its number among the orders in hand, and how many there are. */
  index: number;
  count: number;
  /** Only the open card shows its steps and button; the others are one line each. */
  open: boolean;
  onToggle: () => void;
  onOpen: () => void;
  busy: boolean;
  /** The customer's code, when the order needs one. */
  onAdvance: (code?: string) => void;
  /** Why the last code was refused. */
  codeError?: string;
  receiptBusy: boolean;
  receiptError: string;
  onReceipt: () => void;
  /** How the reading of the receipt goes. */
  receiptNote?: ReceiptNote;
  /** Null when there is nothing to collect. */
  payment: OrderPayment | null;
  /** The method being saved. */
  choosing: PayMethod | null;
  payError: string;
  onChoosePayment: (payment: OrderPayment, method: PayMethod) => void;
  transferBusy: boolean;
  transferError: string;
  onTransfer: () => void;
  onCallShop: () => void;
  onCallCustomer: () => void;
  onDirectionsShop: () => void;
  onDirectionsCustomer: () => void;
};

/** One order in hand: everything about it on one card, ending in the one next step. */
export function ActiveOrderCard({ order, index, count, open, onToggle, onOpen, busy, onAdvance, codeError, receiptBusy, receiptError, onReceipt, receiptNote, payment, choosing, payError, onChoosePayment, transferBusy, transferError, onTransfer, onCallShop, onCallCustomer, onDirectionsShop, onDirectionsCustomer }: ActiveProps) {
  const pickingUp = order.status === 'accepted';
  // The photo comes first but never holds an order back: the shop may have no receipt, or the net may be down.
  const needsPhoto = pickingUp && !order.has_receipt;
  const asksPayment = !pickingUp && payment !== null;
  const unpaid = asksPayment && (!payment.paid_by || choosing !== null);
  const needsCode = !pickingUp && order.needs_code;
  const { roughPin, note } = splitOrderNote(order.note);
  const [code, setCode] = useState('');
  useHoldUpdate(code !== '');
  // What still keeps the order from being handed over: the button says it.
  const missing = pickingUp ? null : asksPayment && !payment.paid_by && !choosing ? 'payment' : needsCode && code.length !== 4 ? 'code' : null;
  // Just accepted: its card opens and the map comes up by itself, and only this once.
  const [mapFirst] = useState(() => pickingUp && wantsPickupMap(order.id));
  useEffect(() => {
    if (!mapFirst) return;
    openPickupMap(null);
    onOpen();
    // Once, when the card first appears.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapFirst]);
  const [mapSeen, setMapSeen] = useState(false);
  useEffect(() => {
    if (open) return () => setMapSeen(true);
  }, [open]);
  // Said once, over that first map.
  const [sayAccepted, setSayAccepted] = useState(mapFirst);
  const several = count > 1;
  const collect = Number(order.order_value_egp) > 0;

  return (
    <View testID={`order-card-${order.id}`} style={styles.card}>
      <Pressable
        testID={`order-head-${order.id}`}
        disabled={!several}
        accessibilityRole={several ? 'button' : undefined}
        accessibilityState={several ? { expanded: open } : undefined}
        onPress={logged(open ? 'اقفل الأوردر' : 'افتح الأوردر', onToggle)}
        style={[styles.head, open && glass.band.info]}
      >
        {several ? (
          <View style={[styles.chip, open && styles.chipOn]}>
            <Text style={[styles.chipText, open && { color: colors.onSign }]}>{index}</Text>
          </View>
        ) : null}
        <View style={styles.headText}>
          <Text accessibilityRole="header" numberOfLines={1} style={styles.name}>
            {order.customer_name || (several ? tr('أوردر {0}', index) : tr('الأوردر'))}
          </Text>
          <Text numberOfLines={1} style={styles.meta}>
            {pickingUp ? tr('استلام من المحل') : open ? tr('من {0}', order.shop_name) : ORDER_STATUS_AR[order.status]}
          </Text>
        </View>
        {collect ? <Money>{formatEgp(order.order_value_egp)}</Money> : null}
        {several ? <Icon name={open ? 'chevron-up' : 'chevron-down'} size={24} /> : null}
      </Pressable>

      {!open ? (
        <Pressable onPress={onToggle} style={styles.peek}>
          <Icon name="map-marker-outline" size={18} color={colors.muted} />
          <Text numberOfLines={1} style={styles.peekText}>{pickingUp ? order.shop_name : order.dropoff_address}</Text>
        </Pressable>
      ) : (
        <View style={styles.body}>
          <OrderMap
            order={order}
            height={150}
            slim
            startFull={mapFirst && !mapSeen}
            fullAction={
              pickingUp ? (
                <View style={{ gap: space[2] }}>
                  {sayAccepted ? <DoneChip text={tr('قبلت الأوردر')} onGone={() => setSayAccepted(false)} /> : null}
                  <Button testID="map-directions" icon="directions" title={tr('الطريق للمحل')} onPress={onDirectionsShop} />
                </View>
              ) : null
            }
          />

          {pickingUp ? (
            <>
              <View>
                <Text style={styles.address}>{order.shop_name}</Text>
                {order.shop_address ? <Body muted>{order.shop_address}</Body> : null}
              </View>
              <Actions>
                <Action icon="directions" label={tr('الطريق للمحل')} onPress={onDirectionsShop} />
                {order.shop_phone ? <Action icon="phone-outline" label={tr('اتصل بالمحل')} onPress={onCallShop} /> : null}
                {!needsPhoto ? <Action testID="receipt" icon="camera-outline" label={tr('صوّر تاني')} onPress={onReceipt} loading={receiptBusy} /> : null}
              </Actions>
              {needsPhoto ? <Body muted>{tr('صوّر الريسيت قبل ما تمشي. العنوان بيتكتب منه، والمحل والإدارة هيشوفوه.')}</Body> : null}
              {order.has_receipt ? (
                <Text testID="receipt-done" style={styles.done}>{tr('الريسيت اتصوّر ✓')}</Text>
              ) : null}
            </>
          ) : null}

          <View style={pickingUp ? styles.after : styles.customer}>
            {pickingUp ? <Text style={styles.meta}>{tr('بعدها توصّل لـ')}</Text> : null}
            {roughPin ? (
              <StatusNote tone="warning" title={tr('الدبوس تقريبي')}>{tr('اسأل العميل على المكان بالظبط.')}</StatusNote>
            ) : null}
            <Text style={[styles.address, pickingUp && styles.addressSmall]}>{order.dropoff_address}</Text>
            <View style={styles.contact}>
              {order.customer_phone ? <Text style={styles.phone}>{`\u2066${toLocalEgyptPhone(order.customer_phone)}\u2069`}</Text> : <View />}
              <Text style={styles.meta}>{tr('رسوم التوصيل {0}', formatEgp(order.delivery_fee_egp))}</Text>
            </View>
            {note ? <InfoRow label={tr('ملاحظة المحل')}>{note}</InfoRow> : null}
            <Actions>
              {!pickingUp ? <Action icon="directions" label={tr('الطريق للعميل')} onPress={onDirectionsCustomer} /> : null}
              {order.customer_phone ? <Action icon="phone-outline" label={tr('اتصل بالعميل')} onPress={onCallCustomer} /> : null}
              {!pickingUp && order.shop_phone ? <Action icon="storefront-outline" label={tr('اتصل بالمحل')} onPress={onCallShop} /> : null}
            </Actions>
          </View>

          {!pickingUp ? (
            <Button testID="receipt" variant="quiet" icon="camera-outline" title={order.has_receipt ? tr('صوّر الريسيت تاني') : tr('صوّر الريسيت')} onPress={onReceipt} loading={receiptBusy} />
          ) : null}
          <ErrorText>{receiptError}</ErrorText>
          <ReceiptStatus order={order} note={receiptNote} />

          {asksPayment ? (
            <PaymentStep number={1} current={missing === 'payment'} payment={payment} choosing={choosing} error={payError} amount={order.order_value_egp} busy={busy} onChoose={(m) => onChoosePayment(payment, m)} transferBusy={transferBusy} transferError={transferError} onTransfer={onTransfer} />
          ) : null}

          {needsCode ? (
            <Step number={asksPayment ? 2 : 1} title={tr('كود التسليم')} done={code.length === 4} current={missing === 'code'}>
              <CodeBoxes testID="delivery-code" label={tr('كود التسليم')} length={4} autoComplete="off" textContentType="none" value={code} onChangeText={(t) => setCode(latinDigits(t))} />
              <Text style={styles.hint}>{tr('4 أرقام عند العميل في لينك المتابعة. مش معاه؟ كلّم المحل.')}</Text>
              <ErrorText>{codeError}</ErrorText>
            </Step>
          ) : null}

          {needsPhoto ? <Button testID="receipt" icon="camera" title={tr('صوّر الريسيت')} onPress={onReceipt} loading={receiptBusy} disabled={busy} /> : null}
          <Button
            testID="advance-order"
            variant={needsPhoto ? 'secondary' : missing ? 'waiting' : 'primary'}
            icon={missing ? 'arrow-up' : pickingUp ? undefined : 'check'}
            title={
              needsPhoto
                ? tr('استلمت من غير ريسيت')
                : pickingUp
                  ? tr('استلمت الأوردر من المحل')
                  : missing === 'payment'
                    ? tr('اختار طريقة الدفع الأول')
                    : missing === 'code'
                      ? tr('اكتب كود التسليم')
                      : tr('سلّمت الأوردر للعميل')
            }
            onPress={() => onAdvance(needsCode ? code : undefined)}
            disabled={receiptBusy || transferBusy || unpaid || (needsCode && code.length !== 4)}
            loading={busy}
          />
        </View>
      )}
    </View>
  );
}

/** A numbered thing to do before handing over, ticked once done. The one still missing is outlined. */
export function Step({ number, title, done, current, children }: { number: number; title: string; done: boolean; current: boolean; children: ReactNode }) {
  return (
    <View style={[styles.step, current && styles.stepCurrent]}>
      <View style={styles.stepHead}>
        <View style={[styles.stepMark, done && styles.chipOn]}>
          {done ? <Icon name="check" size={15} color={colors.onSign} /> : <Text style={styles.stepNumber}>{number}</Text>}
        </View>
        <Text accessibilityRole="header" style={styles.stepTitle}>{title}</Text>
      </View>
      {children}
    </View>
  );
}

type PaymentProps = {
  number: number;
  current: boolean;
  payment: OrderPayment;
  choosing: PayMethod | null;
  error: string;
  amount: number;
  busy: boolean;
  onChoose: (method: PayMethod) => void;
  transferBusy: boolean;
  transferError: string;
  onTransfer: () => void;
};

/** How the customer pays, from what the shop takes. A wallet or InstaPay brings the button that photographs the transfer. */
export function PaymentStep({ number, current, payment, choosing, error, amount, busy, onChoose, transferBusy, transferError, onTransfer }: PaymentProps) {
  const method = choosing ?? payment.paid_by;
  const transfer = payment.transfer_state;
  return (
    <Step number={number} title={tr('العميل دفع إزاي؟')} done={!!payment.paid_by && !choosing} current={current}>
      <View style={styles.methods} accessibilityRole="radiogroup">
        {payChoices(payment.accepts, payment.paid_by).map((m) => {
          const on = method === m;
          return (
            <Pressable
              key={m}
              testID={`pay-${m}`}
              accessibilityRole="radio"
              aria-checked={on}
              disabled={busy || transferBusy || choosing !== null || transfer === 'confirmed'}
              onPress={logged(`الدفع: ${PAID_BY_AR[m]}`, () => onChoose(m))}
              style={[styles.method, on && styles.methodOn]}
            >
              <Text style={[styles.methodText, on && { color: colors.onSign }]}>{PAID_BY_AR[m]}</Text>
            </Pressable>
          );
        })}
      </View>
      <ErrorText>{error}</ErrorText>
      {method === 'cash' ? <Body muted>{tr('خد {0} كاش من العميل، وسلّمهم للمحل.', formatEgp(amount))}</Body> : null}
      {paidByTransfer(method) && !choosing ? (
        <>
          {transfer ? (
            <Text testID="transfer-done" style={transfer === 'refused' ? styles.refused : styles.done}>
              {transfer === 'confirmed' ? tr('التحويل وصل المحل ✓') : transfer === 'refused' ? tr('المحل قال إن التحويل ما وصلش') : tr('صورة التحويل اتبعتت ✓')}
            </Text>
          ) : (
            <Body muted>{tr('صوّر التحويل من موبايل العميل. من غير الصورة المبلغ هيتحسب عليك.')}</Body>
          )}
          {transfer === 'confirmed' ? null : (
            <Button testID="transfer" variant={transfer ? 'secondary' : 'primary'} icon="camera" title={transfer ? tr('صوّر التحويل تاني') : tr('صوّر التحويل')} onPress={onTransfer} loading={transferBusy} disabled={busy} />
          )}
          <ErrorText>{transferError}</ErrorText>
        </>
      ) : null}
    </Step>
  );
}

export const styles = StyleSheet.create({
  card: { ...glass.card, overflow: 'hidden' },
  head: { flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: 64, paddingHorizontal: space[4], paddingVertical: space[2] },
  headText: { flex: 1 },
  chip: { width: 30, height: 30, borderRadius: radius.pill, borderWidth: 1.5, borderColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  chipOn: { backgroundColor: colors.sign, borderColor: colors.sign },
  chipText: { fontFamily: font.heavy, fontSize: fontSize.md, color: colors.accent },
  name: { fontFamily: font.semibold, fontSize: fontSize.lg, lineHeight: 25, color: colors.heading },
  meta: { fontFamily: font.regular, fontSize: fontSize.sm, color: colors.muted },
  peek: { flexDirection: 'row', alignItems: 'center', gap: space[2], paddingHorizontal: space[4], paddingBottom: space[3] },
  peekText: { flex: 1, fontFamily: font.medium, fontSize: fontSize.sm, color: colors.inkSoft },
  body: { padding: space[3], gap: space[3] },
  customer: { gap: space[2], paddingHorizontal: space[1] },
  after: { gap: space[2], padding: space[3], borderRadius: radius.md, backgroundColor: colors.well },
  contact: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[3] },
  phone: { fontFamily: font.semibold, fontSize: fontSize.lg, color: colors.accent, fontVariant: ['tabular-nums'] },
  address: { fontFamily: font.semibold, fontSize: fontSize.xl, lineHeight: 30, color: colors.ink },
  addressSmall: { fontSize: fontSize.lg, lineHeight: 25 },
  step: { gap: space[3], padding: space[3], borderRadius: radius.md, borderWidth: 2, borderColor: colors.line, backgroundColor: colors.surface, boxShadow: shadow.card },
  stepCurrent: { borderColor: colors.accent },
  stepHead: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  stepMark: { width: 24, height: 24, borderRadius: radius.pill, borderWidth: 1.5, borderColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  stepNumber: { fontFamily: font.heavy, fontSize: fontSize.xs, color: colors.accent },
  stepTitle: { flex: 1, fontFamily: font.semibold, fontSize: fontSize.lg, color: colors.ink },
  hint: { fontFamily: font.regular, fontSize: fontSize.sm, color: colors.muted, textAlign: 'center' },
  line: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[3], paddingHorizontal: space[3], borderRadius: radius.md, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  lineText: { fontFamily: font.semibold, fontSize: fontSize.md, color: colors.ink },
  codeLine: { gap: space[2] },
  done: { fontFamily: font.semibold, fontSize: fontSize.md, color: colors.success },
  refused: { fontFamily: font.semibold, fontSize: fontSize.md, color: colors.danger },
  methods: { flexDirection: 'row', gap: space[2] },
  method: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.lineStrong, borderRadius: radius.md, backgroundColor: colors.surface, boxShadow: shadow.card },
  methodOn: { backgroundColor: colors.sign, borderColor: colors.sign },
  methodText: { fontFamily: font.semibold, fontSize: fontSize.md, color: colors.ink },
});
