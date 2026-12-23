import { Action, Actions, Body, Button, ErrorText, Field, InfoRow, Panel, StatusNote, colors, font, fontSize, space, useHoldUpdate } from '@mashaweer/mobile';
import { ORDER_STATUS_AR, formatDistanceAr, formatEgp, latinDigits, minutesAgoAr, toLocalEgyptPhone } from '@mashaweer/shared';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { BoardOrder } from '../lib/board';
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
  /** The customer's transfer: its state once the photo was sent. */
  transfer: string | null;
  transferBusy: boolean;
  transferError: string;
  onTransfer: () => void;
  onCallShop: () => void;
  onCallCustomer: () => void;
  onDirectionsShop: () => void;
  onDirectionsCustomer: () => void;
};

/** The order the courier is carrying, with the one next step as the main button. */
export function ActiveOrderCard({ order, busy, onAdvance, codeError, receiptBusy, receiptError, onReceipt, transfer, transferBusy, transferError, onTransfer, onCallShop, onCallCustomer, onDirectionsShop, onDirectionsCustomer }: ActiveProps) {
  const pickingUp = order.status === 'accepted';
  // The photo comes first but never holds an order back: the shop may have no receipt, or the net may be down.
  const needsPhoto = pickingUp && !order.has_receipt;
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
        {!pickingUp && Number(order.order_value_egp) > 0 ? (
          <>
            {transfer ? (
              <Text testID="transfer-done" style={styles.done}>
                {transfer === 'confirmed' ? 'التحويل وصل المحل ✓' : 'صورة التحويل اتبعتت ✓'}
              </Text>
            ) : (
              <Body muted>العميل دفع بإنستاباي أو محفظة؟ صوّر التحويل من موبايله. لو دفع كاش، كمّل عادي.</Body>
            )}
            {transfer === 'confirmed' ? null : (
              <Button testID="transfer" variant="secondary" icon="camera" title={transfer ? 'صوّر التحويل تاني' : 'صوّر التحويل'} onPress={onTransfer} loading={transferBusy} disabled={busy} />
            )}
            <ErrorText>{transferError}</ErrorText>
          </>
        ) : null}
      </Panel>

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
        disabled={receiptBusy || transferBusy || (needsCode && code.length !== 4)}
        loading={busy}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: space[2] },
  shop: { fontFamily: font.semibold, fontSize: fontSize.lg, color: colors.ink },
  offer: { fontFamily: font.semibold, fontSize: fontSize.md, color: colors.success },
  done: { fontFamily: font.semibold, fontSize: fontSize.md, color: colors.success },
  fee: { fontFamily: font.heavy, fontSize: fontSize.lg, color: colors.sign },
});
