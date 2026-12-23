import { Body, InfoRow, Panel, Screen, StatusNote, colors, daysAr, formatDate, space } from '@mashaweer/mobile';
import { PAYMENT_METHOD_AR, type Tables, formatEgp, subscriptionPlanAr, subscriptionState } from '@mashaweer/shared';
import { StyleSheet, View } from 'react-native';

export type Payment = Pick<Tables<'subscriptions'>, 'id' | 'amount_egp' | 'starts_on' | 'ends_on' | 'method' | 'with_relay'>;

type Props = { payments: Payment[] | null | undefined; onBack: () => void; today?: string };

export function SubscriptionDetails({ payments, onBack, today }: Props) {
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
          بينتهي {formatDate(latest.ends_on)}. كلّم الإدارة عشان تجدّد قبل ما يخلص.
        </StatusNote>
      ) : null}
      {latest && sub.kind === 'expired' ? (
        <StatusNote testID="subscription-state" tone="danger" title="الاشتراك خلص">
          خلص {formatDate(latest.ends_on)}. كلّم الإدارة عشان تجدّده وترجع تطلب طيارين.
        </StatusNote>
      ) : null}
      {payments && payments.length > 0 ? (
        <Panel title="الدفعات">
          {payments.map((p, i) => (
            <View key={p.id} style={[{ gap: space[1] }, i > 0 && styles.next]}>
              <InfoRow label="الاشتراك">{subscriptionPlanAr(p.with_relay)}</InfoRow>
              <InfoRow label="من">{formatDate(p.starts_on)}</InfoRow>
              <InfoRow label="لحد">{formatDate(p.ends_on)}</InfoRow>
              <InfoRow label="المبلغ">
                {formatEgp(p.amount_egp)} · {PAYMENT_METHOD_AR[p.method] ?? p.method}
              </InfoRow>
            </View>
          ))}
        </Panel>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  next: { borderTopWidth: 1, borderTopColor: colors.line, paddingTop: space[3] },
});
