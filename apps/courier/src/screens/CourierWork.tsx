import { formatDate, Body, Button, ErrorText, Field, Panel, PulseRings, PushHelp, SlideIn, StatusNote, colors, font, fontSize, space, useHoldUpdate, usePushState } from '@mashaweer/mobile';
import { type PayMethod, formatEgp, shiftHoldAr, tr } from '@mashaweer/shared';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { BoardOrder } from '../lib/board';
import type { ReceiptNote } from '../lib/receipt-fill';
import { type TrackingMode, canTrackInBackground } from '../lib/tracking';
import type { CourierCashRow, CourierCutRow, OrderPayment } from '../lib/cash';
import type { DaySummary, MyRating } from '../lib/day';
import { AlertHelp } from './AlertHelp';
import { type CourierFee, feeByTransfer, feeChecking } from '../lib/fee';
import { BatteryHelp } from './BatteryHelp';
import { CourierCash } from './CourierCash';
import { LocationHelp } from './LocationHelp';
import { GroupCard } from './GroupCard';
import { cardsOf } from '../lib/cards';
import { ActiveOrderCard, OpenOrderCard } from './OrderCards';

export const PUSH_WHY = tr('الإشعار بيرن أول ما محل قريب منك يطلب طيار. من غيره مش هتعرف بالأوردر الجديد إلا والتطبيق مفتوح قدامك.');

type Props = {
  onShift: boolean;
  tracking: TrackingMode | null;
  shiftBusy: boolean;
  onAllowLocation: () => void;
  onToggleShift: () => void;
  error: string;
  board: BoardOrder[] | null;
  day: DaySummary | null;
  busyOrder: string | null;
  onAccept: (id: string) => void;
  onAdvance: (steps: [BoardOrder, string?][]) => void;
  codeError: { id: string; text: string } | null;
  receiptBusy: string | null;
  receiptError: { id: string; text: string } | null;
  onReceipt: (id: string) => void;
  receiptNotes: Record<string, ReceiptNote>;
  cash: CourierCashRow[];
  cuts: CourierCutRow[];
  /** For the orders in hand with money to collect. */
  payments: OrderPayment[];
  /** The method being saved. */
  choosing: { id: string; method: PayMethod } | null;
  payError: { id: string; text: string } | null;
  onChoosePayment: (payment: OrderPayment, method: PayMethod) => void;
  transferBusy: string | null;
  transferError: { id: string; text: string } | null;
  /** `together`: the photo is of one transfer for all of one customer's orders. */
  onTransfer: (id: string, together?: boolean) => void;
  rating: MyRating | null;
  /** Today's fees are not recorded, so orders can't be accepted. */
  unpaid: boolean;
  /** The last day without a shift fee, in the first two weeks. */
  freeUntil?: string | null;
  /** Today's fee when it can be paid from the app. */
  fee?: CourierFee | null;
  onPayFee?: () => void;
  onCall: (phone: string) => void;
  onDirections: (lat: number, lng: number) => void;
};

/** The approved courier's working screen: shift switch, the order in hand, then open orders. */
export function CourierWork(p: Props) {
  const mine = (p.board ?? []).filter((o) => o.mine);
  const push = usePushState();
  // One order is open at a time: the first, until another is tapped. Null when the courier closed it.
  const [picked, setPicked] = useState<string | null | undefined>(undefined);
  const cards = cardsOf(mine);
  // A card is picked by any of its orders, so it stays open when they are joined or one leaves.
  const openKey = picked === null ? null : (cards.find((c) => c.orders.some((o) => o.id === picked)) ?? cards[0])?.key;
  const open = (p.board ?? []).filter((o) => !o.mine);
  const hold = p.onShift ? shiftHoldAr(mine.length, p.cash) : '';
  // Unpaid, and paying from the app is on: the button to pay takes the place of starting the shift.
  const payable = !!p.onPayFee && p.unpaid && !p.fee?.paid && feeByTransfer(p.fee ?? null) ? p.fee! : null;
  return (
    <View style={{ gap: space[4] }}>
      <Panel title={tr('ورديتك')}>
        <View style={styles.shiftRow}>
          <View style={styles.dotBox}>
            {p.onShift ? <PulseRings size={12} color={colors.success} period={2400} /> : null}
            <View style={[styles.dot, { backgroundColor: p.onShift ? colors.success : colors.muted }]} />
          </View>
          <Text testID="shift-state" style={styles.shiftText}>
            {p.onShift ? tr('إنت في الوردية') : tr('إنت خارج الوردية')}
          </Text>
        </View>
        {p.onShift && p.tracking === 'foreground' && !canTrackInBackground ? (
          <Body muted>{tr('سيب التطبيق مفتوح عشان مكانك يوصل للمحلات. التتبع والشاشة مقفولة شغال في نسخة الـ APK.')}</Body>
        ) : null}
        {p.onShift && push === 'unavailable' ? <Body muted>{tr('الإشعارات مش شغالة هنا. سيب الشاشة دي مفتوحة عشان تشوف الأوردرات الجديدة.')}</Body> : null}
        {p.day ? (
          <Text testID="day-summary" style={styles.day}>
            {p.day.delivered
              ? tr('النهارده: وصّلت {0} أوردر، وتوصيلهم {1}', p.day.delivered, formatEgp(p.day.fees_egp))
              : tr('النهارده: لسه ما وصّلتش أوردرات')}
          </Text>
        ) : null}
        {p.rating?.ratings ? (
          <Text testID="my-rating" style={styles.day}>{tr('تقييمك من المحلات: {0} من 5 ({1})', p.rating.average, p.rating.ratings)}</Text>
        ) : null}
        {hold ? (
          <Text testID="shift-hold" style={styles.hold}>
            {hold}
          </Text>
        ) : null}
        {payable && feeChecking(payable) ? (
          <>
            <StatusNote testID="fee-checking" tone="info" title={tr('بنتأكد من التحويل')}>{tr('أول ما يتأكد، ورديتك هتبدأ لوحدها.')}</StatusNote>
            <Button testID="fee-open" variant="secondary" title={tr('تفاصيل الدفع')} onPress={p.onPayFee!} />
          </>
        ) : null}
        {payable && !feeChecking(payable) ? (
          <>
            <StatusNote testID="fee-unpaid" tone="danger" title={tr('رسوم النهارده لسه ما اتدفعتش')}>{tr('ادفعها من هنا، وورديتك تبدأ أول ما التحويل يتأكد.')}</StatusNote>
            <Button testID="fee-pay" title={tr('ادفع {0} وابدأ الوردية', formatEgp(Number(payable.fee_egp)))} onPress={p.onPayFee!} />
          </>
        ) : null}
        {!payable || p.onShift ? (
          <Button
            testID="toggle-shift"
            variant={p.onShift ? 'secondary' : 'primary'}
            title={p.onShift ? tr('إنهاء الوردية') : tr('ابدأ الوردية')}
            onPress={p.onToggleShift}
            loading={p.shiftBusy}
          />
        ) : null}
      </Panel>

      {p.freeUntil ? (
        <StatusNote testID="fee-free" tone="info" title={tr('من غير رسوم وردية لحد {0}', formatDate(p.freeUntil))}>
          {p.onShift ? undefined : tr('أول أسبوعين من غير رسوم. ابدأ الوردية على طول.')}
        </StatusNote>
      ) : null}

      {p.onShift && p.unpaid && !payable ? (
        <StatusNote testID="unpaid-today" tone="danger" title={tr('رسوم النهارده لسه ما اتسجّلتش')}>{tr('ادفع الرسوم للإدارة عشان تقبل أوردرات ويوصلك إشعارها.')}</StatusNote>
      ) : null}

      {p.onShift && (p.tracking === 'denied' || (p.tracking === 'foreground' && canTrackInBackground)) ? (
        <LocationHelp denied={p.tracking === 'denied'} onAllow={p.onAllowLocation} />
      ) : null}
      {p.onShift ? <PushHelp why={PUSH_WHY} /> : null}
      {p.onShift ? <AlertHelp /> : null}
      {p.onShift && p.tracking === 'background' ? <BatteryHelp /> : null}

      <ErrorText>{p.error}</ErrorText>

      {mine.length > 1 ? (
        <Text testID="orders-in-hand" accessibilityRole="header" style={styles.heading}>{mine.length === 2 ? tr('معاك أوردرين') : tr('معاك {0} أوردرات', mine.length)}</Text>
      ) : null}
      {cards.map(({ key, orders }, i) => {
        const o = orders[0]!;
        const card = {
          index: i + 1,
          count: cards.length,
          open: cards.length === 1 || key === openKey,
          onToggle: () => setPicked(key === openKey ? null : o.id),
          onOpen: () => setPicked(o.id),
          onCallShop: () => o.shop_phone && p.onCall(o.shop_phone),
          onCallCustomer: () => o.customer_phone && p.onCall(o.customer_phone),
          onDirectionsShop: () => p.onDirections(o.shop_lat, o.shop_lng),
          onDirectionsCustomer: () => p.onDirections(o.dropoff_lat, o.dropoff_lng),
        };
        if (orders.length > 1) {
          return (
            <GroupCard
              key={key}
              {...card}
              orders={orders}
              busyOrder={p.busyOrder}
              onAdvance={p.onAdvance}
              codeError={p.codeError}
              receiptBusy={p.receiptBusy}
              receiptError={p.receiptError}
              onReceipt={p.onReceipt}
              receiptNotes={p.receiptNotes}
              payments={p.payments}
              choosing={p.choosing}
              payError={p.payError}
              onChoosePayment={p.onChoosePayment}
              transferBusy={p.transferBusy}
              transferError={p.transferError}
              onTransfer={(id) => p.onTransfer(id, true)}
              onDirections={p.onDirections}
            />
          );
        }
        return (
          <ActiveOrderCard
            key={key}
            {...card}
            order={o}
            busy={p.busyOrder === o.id}
            onAdvance={(code) => p.onAdvance([[o, code]])}
            codeError={p.codeError?.id === o.id ? p.codeError.text : ''}
            receiptBusy={p.receiptBusy === o.id}
            receiptError={p.receiptError?.id === o.id ? p.receiptError.text : ''}
            onReceipt={() => p.onReceipt(o.id)}
            receiptNote={p.receiptNotes[o.id]}
            payment={p.payments.find((x) => x.order_id === o.id) ?? null}
            choosing={p.choosing?.id === o.id ? p.choosing.method : null}
            payError={p.payError?.id === o.id ? p.payError.text : ''}
            onChoosePayment={p.onChoosePayment}
            transferBusy={p.transferBusy === o.id}
            transferError={p.transferError?.id === o.id ? p.transferError.text : ''}
            onTransfer={() => p.onTransfer(o.id)}
          />
        );
      })}

      <CourierCash
        rows={p.cash}
        cuts={p.cuts}
        busy={p.transferBusy}
        error={p.transferError && p.cash.some((r) => r.order_id === p.transferError!.id) ? p.transferError.text : ''}
        onTransfer={p.onTransfer}
        onCall={p.onCall}
      />

      {p.onShift ? (
        <SlideIn style={{ gap: space[3] }}>
          <Text accessibilityRole="header" style={styles.heading}>{tr('أوردرات مستنية طيار {0}', open.length ? `(${open.length})` : '')}</Text>
          {p.board === null ? <Body muted>{tr('بنحمّل…')}</Body> : null}
          {p.board !== null && open.length === 0 ? (
            <StatusNote tone="info" title={tr('مفيش أوردرات دلوقتي')}>{tr('أول ما محل في منطقتك يطلب طيار هيظهر هنا.')}</StatusNote>
          ) : null}
          {open.map((o) => (
            <OpenOrderCard key={o.id} order={o} busy={p.busyOrder === o.id} onAccept={() => p.onAccept(o.id)} />
          ))}
        </SlideIn>
      ) : mine.length === 0 ? (
        <StatusNote tone="info" title={tr('ابدأ الوردية عشان تشوف الأوردرات')}>{tr('ادفع رسوم النهارده الأول.')}</StatusNote>
      ) : null}
    </View>
  );
}

/** Asks for the courier's name when it is missing (accounts registered before names existed). */
export function NamePrompt({ onSave }: { onSave: (name: string) => Promise<string | null> }) {
  const [name, setName] = useState('');
  useHoldUpdate(name !== '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <Panel title={tr('اكتب اسمك')}>
      <Field testID="name-input" label={tr('اسمك بالكامل')} placeholder={tr('زي: محمود سيد')} value={name} onChangeText={setName} hint={tr('المحل هيشوفه لما تقبل أوردر منه.')} />
      <ErrorText>{error}</ErrorText>
      <Button
        title={tr('احفظ الاسم')}
        loading={busy}
        onPress={async () => {
          if (name.trim().length < 2) return setError(tr('اكتب اسمك.'));
          setBusy(true);
          const err = await onSave(name.trim());
          setBusy(false);
          if (err) setError(err);
        }}
      />
    </Panel>
  );
}

const styles = StyleSheet.create({
  shiftRow: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  dot: { width: 12, height: 12, borderRadius: 6 },
  dotBox: { width: 12, height: 12, alignItems: 'center', justifyContent: 'center' },
  shiftText: { fontFamily: font.semibold, fontSize: fontSize.lg, color: colors.ink },
  day: { fontFamily: font.semibold, fontSize: fontSize.md, color: colors.inkSoft },
  hold: { fontFamily: font.semibold, fontSize: fontSize.md, color: colors.warning },
  heading: { fontFamily: font.semibold, fontSize: fontSize.lg, color: colors.ink },
});
