import { Action, Actions, Body, Button, CodeBoxes, DoneChip, ErrorText, Icon, InfoRow, Money, StatusNote, colors, glass, logged, space, useHoldUpdate } from '@mashaweer/mobile';
import { ORDER_STATUS_AR, type PayMethod, formatEgp, latinDigits, ordersCountAr, splitOrderNote, toLocalEgyptPhone, tr } from '@mashaweer/shared';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import type { BoardOrder } from '../lib/board';
import type { OrderPayment } from '../lib/cash';
import { openPickupMap, wantsPickupMap } from '../lib/pickup';
import { PaymentStep, Step, styles } from './OrderCards';
import type { ReceiptNote } from '../lib/receipt-fill';
import { ReceiptStatus } from './ReceiptStatus';
import { OrderMap } from './OrderMap';

type Failed = { id: string; text: string } | null;

type Props = {
  /** Two or more orders of one customer from one shop, at the same step. */
  orders: BoardOrder[];
  index: number;
  count: number;
  open: boolean;
  onToggle: () => void;
  onOpen: () => void;
  busyOrder: string | null;
  onAdvance: (steps: [BoardOrder, string?][]) => void;
  codeError: Failed;
  receiptBusy: string | null;
  receiptError: Failed;
  onReceipt: (id: string) => void;
  receiptNotes: Record<string, ReceiptNote>;
  payments: OrderPayment[];
  choosing: { id: string; method: PayMethod } | null;
  payError: Failed;
  onChoosePayment: (payment: OrderPayment, method: PayMethod) => void;
  transferBusy: string | null;
  transferError: Failed;
  /** One photo of one transfer, filed under this order, for all of them. */
  onTransfer: (id: string) => void;
  onCallShop: () => void;
  onCallCustomer: () => void;
  onDirectionsShop: () => void;
  onDirectionsCustomer: () => void;
  onDirections: (lat: number, lng: number) => void;
};

const sum = (orders: BoardOrder[], of: (o: BoardOrder) => number) => orders.reduce((n, o) => n + (Number(of(o)) || 0), 0);

/** One customer's orders on one card: one payment, and a code for each. */
export function GroupCard({ orders, index, count, open, onToggle, onOpen, busyOrder, onAdvance, codeError, receiptBusy, receiptError, onReceipt, receiptNotes, payments, choosing, payError, onChoosePayment, transferBusy, transferError, onTransfer, onCallShop, onCallCustomer, onDirectionsShop, onDirectionsCustomer, onDirections }: Props) {
  const first = orders[0]!;
  const pickingUp = first.status === 'accepted';
  const several = count > 1;
  const [codes, setCodes] = useState<Record<string, string>>({});
  useHoldUpdate(Object.values(codes).some(Boolean));
  const busy = orders.some((o) => o.id === busyOrder);

  // The photo is filed under the first order with money to collect, and the payment is asked once.
  const collecting = orders.filter((o) => Number(o.order_value_egp) > 0);
  const theirs = pickingUp ? [] : collecting.flatMap((o) => payments.filter((p) => p.order_id === o.id));
  const lead = theirs[0];
  const chosen = theirs.every((p) => p.paid_by === lead?.paid_by) ? lead?.paid_by : null;
  const payment = lead ? ({ ...lead, paid_by: chosen } as OrderPayment) : null;
  const method = lead && choosing?.id === lead.order_id ? choosing.method : null;
  const unpaid = !!payment && (!payment.paid_by || method !== null);

  const needsCode = (o: BoardOrder) => !pickingUp && o.needs_code;
  const ready = orders.filter((o) => !needsCode(o) || codes[o.id]?.length === 4);
  const missing = pickingUp ? null : payment && !payment.paid_by && !method ? 'payment' : ready.length === 0 ? 'code' : null;
  const total = sum(collecting, (o) => Number(o.order_value_egp));
  const two = orders.length === 2;

  const [mapFirst] = useState(() => pickingUp && orders.some((o) => wantsPickupMap(o.id)));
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
  const [sayAccepted, setSayAccepted] = useState(mapFirst);
  const { roughPin } = splitOrderNote(first.note);
  // The same customer can ask for two places: each is shown, with its own way there.
  const elsewhere = orders.filter((o, i) => i > 0 && orders.findIndex((x) => x.dropoff_address === o.dropoff_address) === i);

  const handOver =
    ready.length === orders.length
      ? two
        ? tr('سلّمت الأوردرين للعميل')
        : tr('سلّمت الأوردرات للعميل')
      : tr('سلّمت {0} بس', ready.length === 1 ? tr('أوردر {0}', orders.indexOf(ready[0]!) + 1) : ordersCountAr(ready.length));

  return (
    <View testID="order-group" style={styles.card}>
      <Pressable
        testID="group-head"
        disabled={!several}
        accessibilityRole={several ? 'button' : undefined}
        accessibilityState={several ? { expanded: open } : undefined}
        onPress={logged(open ? 'اقفل الأوردر' : 'افتح الأوردر', onToggle)}
        style={[styles.head, open && glass.band.info]}
      >
        <View style={[styles.chip, open && styles.chipOn]}>
          {several ? <Text style={[styles.chipText, open && { color: colors.onSign }]}>{index}</Text> : <Icon name="account" size={18} color={open ? colors.onSign : colors.accent} />}
        </View>
        <View style={styles.headText}>
          <Text accessibilityRole="header" numberOfLines={1} style={styles.name}>
            {first.customer_name || tr('العميل')}
          </Text>
          <Text testID="group-count" numberOfLines={1} style={styles.meta}>
            {tr('{0} من {1}', ordersCountAr(orders.length), first.shop_name)}
          </Text>
        </View>
        {total > 0 ? <Money testID="group-total">{formatEgp(total)}</Money> : null}
        {several ? <Icon name={open ? 'chevron-up' : 'chevron-down'} size={24} /> : null}
      </Pressable>

      {!open ? (
        <Pressable onPress={onToggle} style={styles.peek}>
          <Icon name="map-marker-outline" size={18} color={colors.muted} />
          <Text numberOfLines={1} style={styles.peekText}>{pickingUp ? first.shop_name : `${ORDER_STATUS_AR[first.status]} · ${first.dropoff_address}`}</Text>
        </Pressable>
      ) : (
        <View style={styles.body}>
          <OrderMap
            order={first}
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
                <Text style={styles.address}>{first.shop_name}</Text>
                {first.shop_address ? <Body muted>{first.shop_address}</Body> : null}
              </View>
              <Actions>
                <Action icon="directions" label={tr('الطريق للمحل')} onPress={onDirectionsShop} />
                {first.shop_phone ? <Action icon="phone-outline" label={tr('اتصل بالمحل')} onPress={onCallShop} /> : null}
              </Actions>
              <Body muted>{tr('صوّر الريسيت قبل ما تمشي. المحل والعميل والإدارة هيشوفوه.')}</Body>
            </>
          ) : null}

          <View style={pickingUp ? styles.after : styles.customer}>
            {pickingUp ? <Text style={styles.meta}>{tr('بعدها توصّل لـ')}</Text> : null}
            {roughPin ? (
              <StatusNote tone="warning" title={tr('الدبوس تقريبي')}>{tr('اسأل العميل على المكان بالظبط.')}</StatusNote>
            ) : null}
            {elsewhere.length ? <Text style={styles.meta}>{tr('أوردر {0}', 1)}</Text> : null}
            <Text style={[styles.address, pickingUp && styles.addressSmall]}>{first.dropoff_address}</Text>
            {elsewhere.map((o) => (
              <View key={o.id} testID="other-address">
                <Text style={styles.meta}>{tr('أوردر {0}', orders.indexOf(o) + 1)}</Text>
                <Text style={[styles.address, pickingUp && styles.addressSmall]}>{o.dropoff_address}</Text>
                {!pickingUp ? (
                  <Actions>
                    <Action icon="directions" label={tr('الطريق لأوردر {0}', orders.indexOf(o) + 1)} onPress={() => onDirections(o.dropoff_lat, o.dropoff_lng)} />
                  </Actions>
                ) : null}
              </View>
            ))}
            <View style={styles.contact}>
              {first.customer_phone ? <Text style={styles.phone}>{`\u2066${toLocalEgyptPhone(first.customer_phone)}\u2069`}</Text> : <View />}
              <Text style={styles.meta}>{tr('رسوم التوصيل {0}', formatEgp(sum(orders, (o) => Number(o.delivery_fee_egp))))}</Text>
            </View>
            {orders.map((o, i) => {
              const { note } = splitOrderNote(o.note);
              return note ? <InfoRow key={o.id} label={tr('أوردر {0}', i + 1)}>{note}</InfoRow> : null;
            })}
            <Actions>
              {!pickingUp ? <Action icon="directions" label={tr('الطريق للعميل')} onPress={onDirectionsCustomer} /> : null}
              {first.customer_phone ? <Action icon="phone-outline" label={tr('اتصل بالعميل')} onPress={onCallCustomer} /> : null}
              {!pickingUp && first.shop_phone ? <Action icon="storefront-outline" label={tr('اتصل بالمحل')} onPress={onCallShop} /> : null}
            </Actions>
          </View>

          {orders.map((o, i) =>
            pickingUp || !o.has_receipt ? (
              <View key={o.id} style={styles.line}>
                <Text style={styles.lineText}>{tr('أوردر {0}', i + 1)}{Number(o.order_value_egp) > 0 ? ` · ${formatEgp(o.order_value_egp)}` : ''}</Text>
                <Button
                  testID={`receipt-${o.id}`}
                  variant="quiet"
                  icon={o.has_receipt ? 'check' : 'camera-outline'}
                  title={o.has_receipt ? tr('الريسيت اتصوّر') : tr('صوّر الريسيت')}
                  onPress={() => onReceipt(o.id)}
                  loading={receiptBusy === o.id}
                />
              </View>
            ) : null,
          )}
          <ErrorText>{orders.some((o) => o.id === receiptError?.id) ? receiptError!.text : ''}</ErrorText>
          {orders.map((o, i) => (
            <ReceiptStatus key={o.id} order={o} note={receiptNotes[o.id]} label={tr('أوردر {0}', i + 1)} />
          ))}

          {payment ? (
            <PaymentStep
              number={1}
              current={missing === 'payment'}
              payment={payment}
              choosing={method}
              error={payError?.id === payment.order_id ? payError.text : ''}
              amount={total}
              busy={busy}
              onChoose={(m) => onChoosePayment(payment, m)}
              transferBusy={transferBusy === payment.order_id}
              transferError={transferError?.id === payment.order_id ? transferError.text : ''}
              onTransfer={() => onTransfer(payment.order_id)}
            />
          ) : null}

          {orders.some(needsCode) ? (
            <Step number={payment ? 2 : 1} title={tr('كود كل أوردر')} done={ready.length === orders.length} current={missing === 'code'}>
              {orders.map((o, i) =>
                needsCode(o) ? (
                  <View key={o.id} style={styles.codeLine}>
                    <Text style={styles.lineText}>{tr('أوردر {0}', i + 1)}{Number(o.order_value_egp) > 0 ? ` · ${formatEgp(o.order_value_egp)}` : ''}</Text>
                    <CodeBoxes testID={`delivery-code-${i + 1}`} label={tr('كود التسليم')} length={4} autoComplete="off" textContentType="none" value={codes[o.id] ?? ''} onChangeText={(t) => setCodes((c) => ({ ...c, [o.id]: latinDigits(t) }))} />
                    <ErrorText>{codeError?.id === o.id ? codeError.text : ''}</ErrorText>
                  </View>
                ) : null,
              )}
              <Text style={styles.hint}>{tr('4 أرقام عند العميل في لينك المتابعة. مش معاه؟ كلّم المحل.')}</Text>
            </Step>
          ) : null}

          <Button
            testID="advance-group"
            variant={missing ? 'waiting' : 'primary'}
            icon={missing ? 'arrow-up' : 'check'}
            title={
              pickingUp
                ? two
                  ? tr('استلمت الأوردرين من المحل')
                  : tr('استلمت الأوردرات من المحل')
                : missing === 'payment'
                  ? tr('اختار طريقة الدفع الأول')
                  : missing === 'code'
                    ? tr('اكتب كود التسليم')
                    : handOver
            }
            onPress={() => onAdvance((pickingUp ? orders : ready).map((o) => [o, needsCode(o) ? codes[o.id] : undefined]))}
            disabled={receiptBusy !== null || transferBusy !== null || unpaid || (!pickingUp && ready.length === 0)}
            loading={busy}
          />
        </View>
      )}
    </View>
  );
}
