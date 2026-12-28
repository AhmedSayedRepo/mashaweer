import { Body, Button, Columns, Grid, InfoRow, Money, Panel, Screen, StatusNote, daysAr, formatDate, useShell } from '@mashaweer/mobile';
import { PAYMENT_METHOD_AR, type Tables, formatEgp, subscriptionPlanAr, subscriptionState, tr } from '@mashaweer/shared';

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
  const shell = useShell();
  const state = (
    <>
      <Body muted>{tr('الاشتراك الشهري ثابت، ومفيش عمولة على الأوردرات.')}</Body>
      {payments === undefined ? <Body muted>{tr('بنحمّل…')}</Body> : null}
      {payments && sub.kind === 'none' ? (
        <StatusNote tone="warning" title={tr('مفيش اشتراك لسه')}>{tr('الإدارة هتسجّله أول ما تتفقوا.')}</StatusNote>
      ) : null}
      {latest && sub.kind === 'active' ? (
        <StatusNote testID="subscription-state" tone="success" title={tr('ساري لحد {0}', formatDate(latest.ends_on))} />
      ) : null}
      {latest && sub.kind === 'ending_soon' ? (
        <StatusNote testID="subscription-state" tone="warning" title={sub.daysLeft === 1 ? tr('آخر يوم النهارده') : tr('فاضل {0}', daysAr(sub.daysLeft))}>{tr('بينتهي {0}. {1}', formatDate(latest.ends_on), renewAmount ? tr('ادفع قبل ما يخلص.') : tr('كلّم الإدارة عشان تجدّد قبل ما يخلص.'))}</StatusNote>
      ) : null}
      {latest && sub.kind === 'expired' ? (
        <StatusNote testID="subscription-state" tone="danger" title={tr('الاشتراك خلص')}>{tr('خلص {0}. {1}', formatDate(latest.ends_on), renewAmount ? tr('ادفع عشان ترجع تطلب طيارين.') : tr('كلّم الإدارة عشان تجدّده وترجع تطلب طيارين.'))}</StatusNote>
      ) : null}
      {renewAmount && onRenew ? <Button testID="renew" title={tr('ادفع {0} وجدّد', formatEgp(renewAmount))} onPress={onRenew} /> : null}
    </>
  );
  const paid = (
    <Grid min={320} fill>
      {payments?.map((p) => (
        <Panel key={p.id} title={subscriptionPlanAr(p.with_relay)} aside={<Money>{formatEgp(p.amount_egp)}</Money>}>
          <InfoRow label={tr('من')}>{formatDate(p.starts_on)}</InfoRow>
          <InfoRow label={tr('لحد')}>{formatDate(p.ends_on)}</InfoRow>
          <InfoRow label={tr('اتدفع')}>{PAYMENT_METHOD_AR[p.method] ?? p.method}</InfoRow>
        </Panel>
      ))}
    </Grid>
  );
  return (
    <Screen sign={{ title: tr('الاشتراك والدفعات'), onBack }}>
      {shell ? <Columns firstWidth={380} first={state} second={paid} /> : <>{state}{paid}</>}
    </Screen>
  );
}
