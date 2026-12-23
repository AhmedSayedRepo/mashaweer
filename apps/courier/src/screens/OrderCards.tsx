import { Action, Actions, Body, Button, ErrorText, Field, InfoRow, Panel, StatusNote, colors, font, fontSize, logged, radius, space, useHoldUpdate } from '@mashaweer/mobile';
import { ORDER_STATUS_AR, PAID_BY_AR, type PayMethod, formatDistanceAr, formatEgp, latinDigits, minutesAgoAr, paidByTransfer, payChoices, toLocalEgyptPhone } from '@mashaweer/shared';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { BoardOrder } from '../lib/board';
import type { OrderPayment } from '../lib/cash';
import { OrderMap } from './OrderMap';

/** One open order in the zone: where to pick up, how far, what it pays. */
export function OpenOrderCard({ order, onAccept, busy }: { order: BoardOrder; onAccept: () => void; busy: boolean }) {
  const distance = formatDistanceAr(order.distance_m);
  return (
    <Panel>
      <View style={styles.top}>
        <Text style={styles.shop}>{order.shop_name}</Text>
        <Text style={styles.fee}>{formatEgp(order.delivery_fee_egp)}</Text>
      </View>
      <Body muted>
        {distance ? `على بعد ${distance} · ` : ''}
        {minutesAgoAr(order.requested_at)}
      </Body>
      {order.offer_until ? <Text testID="offer" style={styles.offer}>إنت أقرب طيار، والأوردر ليك إنت الأول. اقبله قبل ما يروح لغيرك.</Text> : null}
      <InfoRow label="التوصيل لـ">{order.dropoff_address}</InfoRow>
      {Number(order.order_value_egp) > 0 ? <InfoRow label="تحصّل من العميل">{formatEgp(order.order_value_egp)}</InfoRow> : null}
      {order.note ? <InfoRow label="ملاحظة">{order.note}</InfoRow> : null}
      <Button testID={`accept-${order.id}`} icon="check" title="اقبل الأوردر" onPress={onAccept} loading={busy} />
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
  const [code, setCode] = useState('');
  useHoldUpdate(code !== '');
  return (
    <View style={{ gap: space[3] }}>
      <StatusNote tone="info" title={ORDER_STATUS_AR[order.status]}>
        {pickingUp ? `روح ${order.shop_name} واستلم الأوردر.` : 'وصّل الأوردر للعميل.'}
      </StatusNote>

      <OrderMap order={order} />

      <Panel title={pickingUp ? '1. الاستلام من المحل' : 'المحل'}>
        <Text style={styles.shop}>{order.shop_name}</Text>
        {order.shop_address ? <Body muted>{order.shop_address}</Body> : null}
        <Actions>
          {order.shop_phone ? <Action icon="phone-outline" label="اتصل بالمحل" onPress={onCallShop} /> : null}
          {pickingUp ? <Action icon="directions" label="الطريق للمحل" onPress={onDirectionsShop} /> : null}
          {!needsPhoto ? <Action testID="receipt" icon="camera-outline" label={order.has_receipt ? 'صوّر تاني' : 'صوّر الريسيت'} onPress={onReceipt} loading={receiptBusy} /> : null}
        </Actions>
        {needsPhoto ? <Body muted>صوّر الريسيت قبل ما تمشي. الصورة بتظهر للمحل والعميل والإدارة.</Body> : null}
        {order.has_receipt ? (
          <Text testID="receipt-done" style={styles.done}>
            الريسيت اتصوّر ✓
          </Text>
        ) : null}
        <ErrorText>{receiptError}</ErrorText>
      </Panel>

      <Panel title={pickingUp ? '2. التسليم للعميل' : 'التسليم للعميل'}>
        <InfoRow label="العنوان">{order.dropoff_address}</InfoRow>
        {order.customer_name ? <InfoRow label="العميل">{order.customer_name}</InfoRow> : null}
        {order.customer_phone ? <InfoRow label="الموبايل">{toLocalEgyptPhone(order.customer_phone)}</InfoRow> : null}
        {order.note ? <InfoRow label="ملاحظة">{order.note}</InfoRow> : null}
        <InfoRow label="رسوم التوصيل">{formatEgp(order.delivery_fee_egp)}</InfoRow>
        {Number(order.order_value_egp) > 0 ? <InfoRow label="تحصّل من العميل">{formatEgp(order.order_value_egp)}</InfoRow> : null}
        <Actions>
          {order.customer_phone ? <Action icon="phone-outline" label="اتصل بالعميل" onPress={onCallCustomer} /> : null}
          {!pickingUp ? <Action icon="directions" label="الطريق للعميل" onPress={onDirectionsCustomer} /> : null}
        </Actions>
      </Panel>

      {asksPayment ? (
        <PaymentPanel payment={payment} choosing={choosing} error={payError} amount={order.order_value_egp} busy={busy} onChoose={(m) => onChoosePayment(payment, m)} transferBusy={transferBusy} transferError={transferError} onTransfer={onTransfer} />
      ) : null}

      {needsCode ? (
        <Panel>
          <Field
            testID="delivery-code"
            label="كود التسليم"
            hint="4 أرقام مع العميل في لينك المتابعة. لو مش معاه، كلّم المحل."
            value={code}
            onChangeText={(t) => setCode(latinDigits(t))}
            keyboardType="number-pad"
            maxLength={4}
            ltr
          />
          <ErrorText>{codeError}</ErrorText>
        </Panel>
      ) : null}

      {needsPhoto ? <Button testID="receipt" icon="camera" title="صوّر الريسيت" onPress={onReceipt} loading={receiptBusy} disabled={busy} /> : null}
      <Button
        testID="advance-order"
        variant={needsPhoto ? 'secondary' : 'primary'}
        title={needsPhoto ? 'استلمت من غير ريسيت' : pickingUp ? 'استلمت الأوردر من المحل' : 'سلّمت الأوردر للعميل'}
        onPress={() => onAdvance(needsCode ? code : undefined)}
        disabled={receiptBusy || transferBusy || unpaid || (needsCode && code.length !== 4)}
        loading={busy}
      />
      {asksPayment && !payment.paid_by && !choosing ? <Body muted>اختار العميل دفع إزاي عشان تقدر تسلّم الأوردر.</Body> : null}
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
    <Panel title="العميل دفع إزاي؟">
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
      {method === 'cash' ? <Body muted>خد من العميل {formatEgp(amount)} كاش، وسلّمها للمحل.</Body> : null}
      {paidByTransfer(method) && !choosing ? (
        <>
          {transfer ? (
            <Text testID="transfer-done" style={transfer === 'refused' ? styles.refused : styles.done}>
              {transfer === 'confirmed' ? 'التحويل وصل المحل ✓' : transfer === 'refused' ? 'المحل قال إن التحويل ما وصلش' : 'صورة التحويل اتبعتت ✓'}
            </Text>
          ) : (
            <Body muted>صوّر التحويل من موبايل العميل. من غير الصورة المبلغ هيتحسب عليك.</Body>
          )}
          {transfer === 'confirmed' ? null : (
            <Button testID="transfer" variant={transfer ? 'secondary' : 'primary'} icon="camera" title={transfer ? 'صوّر التحويل تاني' : 'صوّر التحويل'} onPress={onTransfer} loading={transferBusy} disabled={busy} />
          )}
          <ErrorText>{transferError}</ErrorText>
        </>
      ) : null}
    </Panel>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: space[2] },
  shop: { fontFamily: font.semibold, fontSize: fontSize.lg, color: colors.ink },
  offer: { fontFamily: font.semibold, fontSize: fontSize.md, color: colors.success },
  done: { fontFamily: font.semibold, fontSize: fontSize.md, color: colors.success },
  refused: { fontFamily: font.semibold, fontSize: fontSize.md, color: colors.danger },
  methods: { flexDirection: 'row', gap: space[2] },
  method: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.lineStrong, borderRadius: radius.md, backgroundColor: colors.surface },
  methodOn: { backgroundColor: colors.sign, borderColor: colors.sign },
  methodText: { fontFamily: font.semibold, fontSize: fontSize.md, color: colors.ink },
  fee: { fontFamily: font.heavy, fontSize: fontSize.lg, color: colors.sign },
});
