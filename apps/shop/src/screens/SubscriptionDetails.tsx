import { Body, Button, InfoRow, Money, Panel, Screen, StatusNote, daysAr, formatDate } from '@mashaweer/mobile';
import { PAYMENT_METHOD_AR, type Tables, formatEgp, subscriptionPlanAr, subscriptionState } from '@mashaweer/shared';

export type Payment = Pick<Tables<'subscriptions'>, 'id' | 'amount_egp' | 'starts_on' | 'ends_on' | 'method' | 'with_relay'>;

type Props = {
  payments: Payment[] | null | undefined;
  onBack: () => void;
  today?: string;
  /** The month's amount, when the shop can pay it from the app. */
  renewAmount?: number;
  onRenew?: () => void;
};

export function SubscriptionDetails({ payments, onBack, today, renewAmount, onRenew }: Props) {
  const latest = payments?.[0] ?? null;
  const sub = subscriptionState(latest?.ends_on ?? null, today);
  return (
    <Screen sign={{ title: 'الاشتراك والدفعات', onBack }}>
      <Body muted>الاشتراك الشهري ثابت، ومفيش عمولة على الأوردرات.</Body>
      {payments === undefined ? <Body muted>بنحمّل…</Body> : null}
      {payments && sub.kind === 'none' ? (
        <StatusNote tone="warning" title="مفيش اشتراك لسه">
          الإدارة هتسجّله أول ما تتفقوا.
        </StatusNote>
      ) : null}
      {latest && sub.kind === 'active' ? (
        <StatusNote testID="subscription-state" tone="success" title={`ساري لحد ${formatDate(latest.ends_on)}`} />
      ) : null}
      {latest && sub.kind === 'ending_soon' ? (
        <StatusNote testID="subscription-state" tone="warning" title={sub.daysLeft === 1 ? 'آخر يوم النهارده' : `فاضل ${daysAr(sub.daysLeft)}`}>
          بينتهي {formatDate(latest.ends_on)}. {renewAmount ? 'ادفع قبل ما يخلص.' : 'كلّم الإدارة عشان تجدّد قبل ما يخلص.'}
        </StatusNote>
      ) : null}
      {latest && sub.kind === 'expired' ? (
        <StatusNote testID="subscription-state" tone="danger" title="الاشتراك خلص">
          خلص {formatDate(latest.ends_on)}. {renewAmount ? 'ادفع عشان ترجع تطلب طيارين.' : 'كلّم الإدارة عشان تجدّده وترجع تطلب طيارين.'}
        </StatusNote>
      ) : null}
      {renewAmount && onRenew ? <Button testID="renew" title={`ادفع ${formatEgp(renewAmount)} وجدّد`} onPress={onRenew} /> : null}
      {payments?.map((p) => (
        <Panel key={p.id} title={subscriptionPlanAr(p.with_relay)} aside={<Money>{formatEgp(p.amount_egp)}</Money>}>
          <InfoRow label="من">{formatDate(p.starts_on)}</InfoRow>
          <InfoRow label="لحد">{formatDate(p.ends_on)}</InfoRow>
          <InfoRow label="اتدفع">{PAYMENT_METHOD_AR[p.method] ?? p.method}</InfoRow>
        </Panel>
      ))}
    </Screen>
  );
}
