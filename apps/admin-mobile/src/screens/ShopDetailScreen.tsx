import { colors, formatDate, InfoRow } from '@mashaweer/mobile';
import { formatEgp, PAYMENT_METHOD_AR } from '@mashaweer/shared';
import { useState } from 'react';
import { View } from 'react-native';
import { setShopStatus, type ShopDetail } from '../lib/data';
import { subscriptionView } from '../lib/format';
import { SubscriptionSheet } from '../ui/forms';
import {
  AppHeader,
  Badge,
  Btn,
  Empty,
  kit,
  Note,
  Page,
  PhoneLink,
  Row,
  Section,
  Spinner,
  ZoneTag,
} from '../ui/kit';
import { SHOP_STATUS } from './AccountsScreen';
import { OrderRow } from './OrdersScreen';

export function ShopDetailScreen({
  data,
  today,
  now,
  error,
  onBack,
  onChanged,
  onOpenOrder,
}: {
  data: ShopDetail | null;
  today: string;
  now: number;
  error?: boolean;
  onBack: () => void;
  onChanged: () => void;
  onOpenOrder: (id: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState(false);
  const [actionError, setActionError] = useState('');
  const shop = data?.shop;

  if (!data) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.ground }}>
        <AppHeader title="محل" onBack={onBack} />
        {error ? <Note tone="bad">مقدرناش نجيب بيانات المحل.</Note> : <Spinner />}
      </View>
    );
  }
  if (!shop) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.ground }}>
        <AppHeader title="محل" onBack={onBack} />
        <Page>
          <Note tone="warn">المحل ده مش موجود.</Note>
        </Page>
      </View>
    );
  }

  const [label, tone] = SHOP_STATUS[shop.status];
  const sub = subscriptionView(data.subs[0]?.ends_on, today);

  async function change(status: 'active' | 'suspended') {
    setBusy(true);
    setActionError('');
    const err = await setShopStatus(shop!.id, status);
    setBusy(false);
    if (err) setActionError(err);
    onChanged();
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.ground }}>
      <AppHeader title={shop.name} meta={shop.category} onBack={onBack} />
      <Page>
        <View style={kit.inline}>
          <Badge tone={tone}>{label}</Badge>
          {shop.status === 'active' ? <Badge tone={sub.tone}>{`الاشتراك: ${sub.label}`}</Badge> : null}
        </View>
        {actionError ? <Note tone="bad">{actionError}</Note> : null}

        <View style={kit.inline}>
          {shop.status !== 'active' ? (
            <Btn grow icon="checkmark" title="فعّل المحل" busy={busy} onPress={() => change('active')} />
          ) : (
            <Btn grow icon="receipt-outline" title="سجّل اشتراك" onPress={() => setRecording(true)} />
          )}
          {shop.status === 'active' ? (
            <Btn
              variant="danger"
              icon="pause-circle-outline"
              title="أوقف"
              busy={busy}
              onPress={() => change('suspended')}
            />
          ) : null}
        </View>

        <Section title="بيانات المحل">
          <View style={{ padding: 16, gap: 10 }}>
            <InfoRow label="العنوان">{shop.address_text || '—'}</InfoRow>
            <InfoRow label="المنطقة">{shop.zones?.name ?? '—'}</InfoRow>
            <InfoRow label="سجّل">{formatDate(shop.created_at.slice(0, 10))}</InfoRow>
            <InfoRow label="عملاء محفوظين">{String(data.customers)}</InfoRow>
            <View style={kit.inline}>
              <ZoneTag name={shop.zones?.name} />
              <PhoneLink value={shop.phone ?? shop.profiles?.phone} />
            </View>
          </View>
        </Section>

        <Section title="الاشتراكات" count={data.subs.length}>
          {data.subs.length === 0 ? <Empty icon="receipt-outline" title="مفيش اشتراكات متسجّلة" /> : null}
          {data.subs.map((x) => (
            <Row
              key={x.id}
              title={formatEgp(x.amount_egp)}
              badge={<Badge tone="none">{PAYMENT_METHOD_AR[x.method] ?? x.method}</Badge>}
              lines={[`من ${formatDate(x.starts_on)} لحد ${formatDate(x.ends_on)}`]}
            />
          ))}
        </Section>

        <Section title="آخر الأوردرات" count={data.orders.length}>
          {data.orders.length === 0 ? <Empty icon="file-tray-outline" title="لسه مفيش أوردرات" /> : null}
          {data.orders.map((o) => (
            <OrderRow key={o.id} o={o} now={now} onPress={() => onOpenOrder(o.id)} />
          ))}
        </Section>
      </Page>
      <SubscriptionSheet
        shop={{ id: shop.id, name: shop.name }}
        open={recording}
        onClose={() => setRecording(false)}
        onDone={onChanged}
      />
    </View>
  );
}
