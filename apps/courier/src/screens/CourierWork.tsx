import { Body, Button, ErrorText, Field, Panel, PushHelp, StatusNote, colors, font, fontSize, space, useHoldUpdate, usePushState } from '@mashaweer/mobile';
import { type PayMethod, formatEgp, shiftHoldAr } from '@mashaweer/shared';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { BoardOrder } from '../lib/board';
import { type TrackingMode, canTrackInBackground } from '../lib/tracking';
import type { CourierCashRow, OrderPayment } from '../lib/cash';
import type { DaySummary, MyRating } from '../lib/day';
import { AlertHelp } from './AlertHelp';
import { type CourierFee, feeByTransfer, feeChecking } from '../lib/fee';
import { BatteryHelp } from './BatteryHelp';
import { CourierCash } from './CourierCash';
import { LocationHelp } from './LocationHelp';
import { ActiveOrderCard, OpenOrderCard } from './OrderCards';

export const PUSH_WHY = 'الإشعار بيرن أول ما محل قريب منك يطلب طيار. من غيره مش هتعرف بالأوردر الجديد إلا والتطبيق مفتوح قدامك.';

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
  onAdvance: (o: BoardOrder, code?: string) => void;
  codeError: string;
  receiptBusy: string | null;
  receiptError: string;
  onReceipt: (id: string) => void;
  cash: CourierCashRow[];
  /** For the orders in hand with money to collect. */
  payments: OrderPayment[];
  /** The method being saved. */
  choosing: { id: string; method: PayMethod } | null;
  payError: { id: string; text: string } | null;
  onChoosePayment: (payment: OrderPayment, method: PayMethod) => void;
  transferBusy: string | null;
  transferError: { id: string; text: string } | null;
  onTransfer: (id: string) => void;
  rating: MyRating | null;
  /** Today's fees are not recorded, so orders can't be accepted. */
  unpaid: boolean;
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
  const open = (p.board ?? []).filter((o) => !o.mine);
  const hold = p.onShift ? shiftHoldAr(mine.length, p.cash) : '';
  // Unpaid, and paying from the app is on: the button to pay takes the place of starting the shift.
  const payable = !!p.onPayFee && p.unpaid && !p.fee?.paid && feeByTransfer(p.fee ?? null) ? p.fee! : null;
  return (
    <View style={{ gap: space[4] }}>
      <Panel title="ورديتك">
        <View style={styles.shiftRow}>
          <View style={[styles.dot, { backgroundColor: p.onShift ? colors.success : colors.muted }]} />
          <Text testID="shift-state" style={styles.shiftText}>
            {p.onShift ? 'إنت في الوردية' : 'إنت خارج الوردية'}
          </Text>
        </View>
        {p.onShift && p.tracking === 'foreground' && !canTrackInBackground ? (
          <Body muted>سيب التطبيق مفتوح عشان مكانك يوصل للمحلات. التتبع والشاشة مقفولة شغال في نسخة الـ APK.</Body>
        ) : null}
        {p.onShift && push === 'unavailable' ? <Body muted>الإشعارات مش شغالة هنا. سيب الشاشة دي مفتوحة عشان تشوف الأوردرات الجديدة.</Body> : null}
        {p.day ? (
          <Text testID="day-summary" style={styles.day}>
            {p.day.delivered
              ? `النهارده: وصّلت ${p.day.delivered} أوردر، وتوصيلهم ${formatEgp(p.day.fees_egp)}`
              : 'النهارده: لسه ما وصّلتش أوردرات'}
          </Text>
        ) : null}
        {p.rating?.ratings ? (
          <Text testID="my-rating" style={styles.day}>
            تقييمك من المحلات: {p.rating.average} من 5 ({p.rating.ratings})
          </Text>
        ) : null}
        {hold ? (
          <Text testID="shift-hold" style={styles.hold}>
            {hold}
          </Text>
        ) : null}
        {payable && feeChecking(payable) ? (
          <>
            <StatusNote testID="fee-checking" tone="info" title="بنتأكد من التحويل">
              أول ما يتأكد، ورديتك هتبدأ لوحدها.
            </StatusNote>
            <Button testID="fee-open" variant="secondary" title="تفاصيل الدفع" onPress={p.onPayFee!} />
          </>
        ) : null}
        {payable && !feeChecking(payable) ? (
          <>
            <StatusNote testID="fee-unpaid" tone="danger" title="رسوم النهارده لسه ما اتدفعتش">
              ادفعها من هنا، وورديتك تبدأ أول ما التحويل يتأكد.
            </StatusNote>
            <Button testID="fee-pay" title={`ادفع ${formatEgp(Number(payable.fee_egp))} وابدأ الوردية`} onPress={p.onPayFee!} />
          </>
        ) : null}
        {!payable || p.onShift ? (
          <Button
            testID="toggle-shift"
            variant={p.onShift ? 'secondary' : 'primary'}
            title={p.onShift ? 'إنهاء الوردية' : 'ابدأ الوردية'}
            onPress={p.onToggleShift}
            loading={p.shiftBusy}
          />
        ) : null}
      </Panel>

      {p.onShift && p.unpaid && !payable ? (
        <StatusNote testID="unpaid-today" tone="danger" title="رسوم النهارده لسه ما اتسجّلتش">
          ادفع الرسوم للإدارة عشان تقبل أوردرات ويوصلك إشعارها.
        </StatusNote>
      ) : null}

      {p.onShift && (p.tracking === 'denied' || (p.tracking === 'foreground' && canTrackInBackground)) ? (
        <LocationHelp denied={p.tracking === 'denied'} onAllow={p.onAllowLocation} />
      ) : null}
      {p.onShift ? <PushHelp why={PUSH_WHY} /> : null}
      {p.onShift ? <AlertHelp /> : null}
      {p.onShift && p.tracking === 'background' ? <BatteryHelp /> : null}

      <ErrorText>{p.error}</ErrorText>

      {mine.map((o) => (
        <ActiveOrderCard
          key={o.id}
          order={o}
          busy={p.busyOrder === o.id}
          onAdvance={(code) => p.onAdvance(o, code)}
          codeError={p.codeError}
          receiptBusy={p.receiptBusy === o.id}
          receiptError={p.receiptError}
          onReceipt={() => p.onReceipt(o.id)}
          payment={p.payments.find((x) => x.order_id === o.id) ?? null}
          choosing={p.choosing?.id === o.id ? p.choosing.method : null}
          payError={p.payError?.id === o.id ? p.payError.text : ''}
          onChoosePayment={p.onChoosePayment}
          transferBusy={p.transferBusy === o.id}
          transferError={p.transferError?.id === o.id ? p.transferError.text : ''}
          onTransfer={() => p.onTransfer(o.id)}
          onCallShop={() => o.shop_phone && p.onCall(o.shop_phone)}
          onCallCustomer={() => o.customer_phone && p.onCall(o.customer_phone)}
          onDirectionsShop={() => p.onDirections(o.shop_lat, o.shop_lng)}
          onDirectionsCustomer={() => p.onDirections(o.dropoff_lat, o.dropoff_lng)}
        />
      ))}

      <CourierCash
        rows={p.cash}
        busy={p.transferBusy}
        error={p.transferError && p.cash.some((r) => r.order_id === p.transferError!.id) ? p.transferError.text : ''}
        onTransfer={p.onTransfer}
        onCall={p.onCall}
      />

      {p.onShift ? (
        <View style={{ gap: space[3] }}>
          <Text accessibilityRole="header" style={styles.heading}>
            أوردرات مستنية طيار {open.length ? `(${open.length})` : ''}
          </Text>
          {p.board === null ? <Body muted>بنحمّل…</Body> : null}
          {p.board !== null && open.length === 0 ? (
            <StatusNote tone="info" title="مفيش أوردرات دلوقتي">
              أول ما محل في منطقتك يطلب طيار هيظهر هنا.
            </StatusNote>
          ) : null}
          {open.map((o) => (
            <OpenOrderCard key={o.id} order={o} busy={p.busyOrder === o.id} onAccept={() => p.onAccept(o.id)} />
          ))}
        </View>
      ) : mine.length === 0 ? (
        <StatusNote tone="info" title="ابدأ الوردية عشان تشوف الأوردرات">
          ادفع رسوم النهارده الأول.
        </StatusNote>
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
    <Panel title="اكتب اسمك">
      <Field testID="name-input" label="اسمك بالكامل" placeholder="زي: محمود سيد" value={name} onChangeText={setName} hint="المحل هيشوفه لما تقبل أوردر منه." />
      <ErrorText>{error}</ErrorText>
      <Button
        title="احفظ الاسم"
        loading={busy}
        onPress={async () => {
          if (name.trim().length < 2) return setError('اكتب اسمك.');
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
  shiftText: { fontFamily: font.semibold, fontSize: fontSize.lg, color: colors.ink },
  day: { fontFamily: font.semibold, fontSize: fontSize.md, color: colors.inkSoft },
  hold: { fontFamily: font.semibold, fontSize: fontSize.md, color: colors.warning },
  heading: { fontFamily: font.semibold, fontSize: fontSize.lg, color: colors.ink },
});
