import { Action, Actions, Body, Button, DoneChip, ErrorText, Field, Figures, InfoRow, Money, Panel, Route, StatusNote, colors, font, fontSize, logged, radius, space, useHoldUpdate, shadow } from '@mashaweer/mobile';
import { ORDER_STATUS_AR, PAID_BY_AR, type PayMethod, areaText, formatDistanceAr, formatEgp, latinDigits, minutesAgoAr, paidByTransfer, payChoices, splitOrderNote, toLocalEgyptPhone, tr } from '@mashaweer/shared';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { BoardOrder } from '../lib/board';
import type { OrderPayment } from '../lib/cash';
import { openPickupMap, wantsPickupMap } from '../lib/pickup';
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
  busy: boolean;
  /** The customer's code, when the order needs one. */
  onAdvance: (code?: string) => void;
  /** Why the last code was refused. */
  codeError?: string;
  receiptBusy: boolean;
  receiptError: string;
  onReceipt: () => void;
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

/** The order the courier is carrying, with the one next step as the main button. */
export function ActiveOrderCard({ order, busy, onAdvance, codeError, receiptBusy, receiptError, onReceipt, payment, choosing, payError, onChoosePayment, transferBusy, transferError, onTransfer, onCallShop, onCallCustomer, onDirectionsShop, onDirectionsCustomer }: ActiveProps) {
  const pickingUp = order.status === 'accepted';
  // The photo comes first but never holds an order back: the shop may have no receipt, or the net may be down.
  const needsPhoto = pickingUp && !order.has_receipt;
  const asksPayment = !pickingUp && payment !== null;
  const unpaid = asksPayment && (!payment.paid_by || choosing !== null);
  const needsCode = !pickingUp && order.needs_code;
  const { roughPin, note } = splitOrderNote(order.note);
  const [code, setCode] = useState('');
  useHoldUpdate(code !== '');
  // Just accepted: the map comes up by itself, and only this once.
  const [mapFirst] = useState(() => pickingUp && wantsPickupMap(order.id));
  useEffect(() => {
    if (mapFirst) openPickupMap(null);
  }, [mapFirst]);
  // Said once, over that first map.
  const [sayAccepted, setSayAccepted] = useState(mapFirst);
  return (
    <View style={{ gap: space[3] }}>
      <StatusNote tone="info" title={ORDER_STATUS_AR[order.status]}>
        {pickingUp ? tr('روح {0} واستلم الأوردر.', order.shop_name) : tr('وصّل الأوردر للعميل.')}
      </StatusNote>

      <OrderMap
        order={order}
        startFull={mapFirst}
        fullAction={
          pickingUp ? (
            <View style={{ gap: space[2] }}>
              {sayAccepted ? <DoneChip text={tr('قبلت الأوردر')} onGone={() => setSayAccepted(false)} /> : null}
              <Button testID="map-directions" icon="directions" title={tr('الطريق للمحل')} onPress={onDirectionsShop} />
            </View>
          ) : null
        }
      />

      <Panel title={pickingUp ? tr('1. الاستلام من المحل') : tr('المحل')}>
        <Text style={styles.shop}>{order.shop_name}</Text>
        {order.shop_address ? <Body muted>{order.shop_address}</Body> : null}
        <Actions>
          {order.shop_phone ? <Action icon="phone-outline" label={tr('اتصل بالمحل')} onPress={onCallShop} /> : null}
          {pickingUp ? <Action icon="directions" label={tr('الطريق للمحل')} onPress={onDirectionsShop} /> : null}
          {!needsPhoto ? <Action testID="receipt" icon="camera-outline" label={order.has_receipt ? tr('صوّر تاني') : tr('صوّر الريسيت')} onPress={onReceipt} loading={receiptBusy} /> : null}
        </Actions>
        {needsPhoto ? <Body muted>{tr('صوّر الريسيت قبل ما تمشي. المحل والعميل والإدارة هيشوفوه.')}</Body> : null}
        {order.has_receipt ? (
          <Text testID="receipt-done" style={styles.done}>{tr('الريسيت اتصوّر ✓')}</Text>
        ) : null}
        <ErrorText>{receiptError}</ErrorText>
      </Panel>

      <Panel title={pickingUp ? tr('2. التسليم للعميل') : tr('التسليم للعميل')}>
        {roughPin ? (
          <StatusNote tone="warning" title={tr('الدبوس تقريبي')}>{tr('اسأل العميل على المكان بالظبط.')}</StatusNote>
        ) : null}
        <View>
          {order.customer_name ? <Text style={styles.shop}>{order.customer_name}</Text> : null}
          {order.customer_phone ? <Text style={styles.phone}>{`\u2066${toLocalEgyptPhone(order.customer_phone)}\u2069`}</Text> : null}
        </View>
        <Text style={styles.address}>{order.dropoff_address}</Text>
        {note ? <InfoRow label={tr('ملاحظة المحل')}>{note}</InfoRow> : null}
        <Figures
          items={[
            ...(Number(order.order_value_egp) > 0 ? [{ label: tr('هتحصّل من العميل'), value: formatEgp(order.order_value_egp) }] : []),
            { label: tr('رسوم التوصيل'), value: formatEgp(order.delivery_fee_egp) },
          ]}
        />
        <Actions>
          {order.customer_phone ? <Action icon="phone-outline" label={tr('اتصل بالعميل')} onPress={onCallCustomer} /> : null}
          {!pickingUp ? <Action icon="directions" label={tr('الطريق للعميل')} onPress={onDirectionsCustomer} /> : null}
        </Actions>
      </Panel>

      {asksPayment ? (
        <PaymentPanel payment={payment} choosing={choosing} error={payError} amount={order.order_value_egp} busy={busy} onChoose={(m) => onChoosePayment(payment, m)} transferBusy={transferBusy} transferError={transferError} onTransfer={onTransfer} />
      ) : null}

      {needsCode ? (
        <Panel title={tr('تأكيد التسليم')}>
          <Field
            testID="delivery-code"
            label={tr('كود التسليم')}
            hint={tr('4 أرقام عند العميل في لينك المتابعة. مش معاه؟ كلّم المحل.')}
            value={code}
            onChangeText={(t) => setCode(latinDigits(t))}
            keyboardType="number-pad"
            maxLength={4}
            ltr
          />
          <ErrorText>{codeError}</ErrorText>
        </Panel>
      ) : null}

      {needsPhoto ? <Button testID="receipt" icon="camera" title={tr('صوّر الريسيت')} onPress={onReceipt} loading={receiptBusy} disabled={busy} /> : null}
      <Button
        testID="advance-order"
        variant={needsPhoto ? 'secondary' : 'primary'}
        title={needsPhoto ? tr('استلمت من غير ريسيت') : pickingUp ? tr('استلمت الأوردر من المحل') : tr('سلّمت الأوردر للعميل')}
        onPress={() => onAdvance(needsCode ? code : undefined)}
        disabled={receiptBusy || transferBusy || unpaid || (needsCode && code.length !== 4)}
        loading={busy}
      />
      {asksPayment && !payment.paid_by && !choosing ? <Body muted>{tr('اختار طريقة الدفع الأول، وبعدين سلّم.')}</Body> : null}
    </View>
  );
}

type PaymentProps = {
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
function PaymentPanel({ payment, choosing, error, amount, busy, onChoose, transferBusy, transferError, onTransfer }: PaymentProps) {
  const method = choosing ?? payment.paid_by;
  const transfer = payment.transfer_state;
  return (
    <Panel title={tr('العميل دفع إزاي؟')}>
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
    </Panel>
  );
}

const styles = StyleSheet.create({
  shop: { fontFamily: font.semibold, fontSize: fontSize.lg, color: colors.ink },
  meta: { fontFamily: font.regular, fontSize: fontSize.sm, color: colors.muted },
  phone: { fontFamily: font.semibold, fontSize: fontSize.lg, color: colors.accent, fontVariant: ['tabular-nums'] },
  address: { fontFamily: font.semibold, fontSize: fontSize.xl, lineHeight: 30, color: colors.ink },
  done: { fontFamily: font.semibold, fontSize: fontSize.md, color: colors.success },
  refused: { fontFamily: font.semibold, fontSize: fontSize.md, color: colors.danger },
  methods: { flexDirection: 'row', gap: space[2] },
  method: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.lineStrong, borderRadius: radius.md, backgroundColor: colors.surface, boxShadow: shadow.card },
  methodOn: { backgroundColor: colors.sign, borderColor: colors.sign },
  methodText: { fontFamily: font.semibold, fontSize: fontSize.md, color: colors.ink },
});
