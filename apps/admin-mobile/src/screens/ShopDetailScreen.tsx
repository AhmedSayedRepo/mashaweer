import { colors, formatDate, InfoRow, glass } from '@mashaweer/mobile';
import { formatEgp, PAYMENT_METHOD_AR, subscriptionPlanAr, tr } from '@mashaweer/shared';
import { useState } from 'react';
import { View } from 'react-native';
import { deletePayment, deleteStaff, setRestaurant, setShopStatus, type ShopDetail } from '../lib/data';
import { subscriptionView } from '../lib/format';
import { AccountSheet, DeleteSheet, eraseProps } from '../ui/account';
import { OwnShop } from '../ui/own-shop';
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
  SwitchRow,
  ZoneTag,
} from '../ui/kit';
import { ShopSla } from '../ui/sla';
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
  const [editing, setEditing] = useState(false);
  const [erasing, setErasing] = useState(false);
  const [payment, setPayment] = useState<{ id: string; what: string } | null>(null);
  const [staff, setStaff] = useState<{ id: string; name: string } | null>(null);
  const shop = data?.shop;

  if (!data) {
    return (
      <View style={{ flex: 1, ...glass.page }}>
        <AppHeader title={tr('محل')} onBack={onBack} />
        {error ? <Note tone="bad">{tr('مقدرناش نجيب بيانات المحل.')}</Note> : <Spinner />}
      </View>
    );
  }
  if (!shop) {
    return (
      <View style={{ flex: 1, ...glass.page }}>
        <AppHeader title={tr('محل')} onBack={onBack} />
        <Page>
          <Note tone="warn">{tr('المحل ده مش موجود.')}</Note>
        </Page>
      </View>
    );
  }

  const [label, tone] = SHOP_STATUS[shop.status];
  const sub = subscriptionView(data.subs[0]?.ends_on, today);

  async function markRestaurant(on: boolean) {
    setActionError('');
    const err = await setRestaurant(shop!.id, on);
    if (err) setActionError(err);
    onChanged();
  }

  async function change(status: 'active' | 'suspended') {
    setBusy(true);
    setActionError('');
    const err = await setShopStatus(shop!.id, status);
    setBusy(false);
    if (err) setActionError(err);
    onChanged();
  }

  return (
    <View style={{ flex: 1, ...glass.page }}>
      <AppHeader title={shop.name} meta={shop.category} onBack={onBack} action={shop.profiles?.phone ? { icon: 'create-outline', label: tr('عدّل'), onPress: () => setEditing(true) } : undefined} />
      <Page>
        <View style={kit.inline}>
          <Badge tone={tone}>{label}</Badge>
          {shop.status === 'active' ? <Badge tone={sub.tone}>{tr('الاشتراك: {0}', sub.label)}</Badge> : null}
        </View>
        {actionError ? <Note tone="bad">{actionError}</Note> : null}

        <View style={kit.inline}>
          {shop.status !== 'active' ? (
            <Btn grow icon="checkmark" title={tr('فعّل المحل')} busy={busy} onPress={() => change('active')} />
          ) : (
            <Btn grow icon="receipt-outline" title={tr('سجّل اشتراك')} onPress={() => setRecording(true)} />
          )}
          {shop.status === 'active' ? (
            <Btn
              variant="danger"
              icon="pause-circle-outline"
              title={tr('أوقف')}
              busy={busy}
              onPress={() => change('suspended')}
            />
          ) : null}
        </View>

        <ShopSla key={`${shop.sla_minutes}-${data.slaStandard}`} shop={shop.id} own={shop.sla_minutes} standard={data.slaStandard} onSaved={onChanged} />

        <Section title={tr('نوع التوصيل')}>
          <View style={{ padding: 16 }}>
            <SwitchRow title={tr('مطعم')} hint={tr('أوردر المطعم بيتوصّل لوحده: الطيار ما ياخدش معاه أوردر تاني. سعره من الإعدادات.')} value={shop.is_restaurant} onChange={markRestaurant} />
          </View>
        </Section>

        <Section title={tr('بيانات المحل')}>
          <View style={{ padding: 16, gap: 10 }}>
            <InfoRow label={tr('العنوان')}>{shop.address_text || '—'}</InfoRow>
            <InfoRow label={tr('المنطقة')}>{shop.zones?.name ?? '—'}</InfoRow>
            <InfoRow label={tr('سجّل')}>{formatDate(shop.created_at.slice(0, 10))}</InfoRow>
            <InfoRow label={tr('عملاء محفوظين')}>{String(data.customers)}</InfoRow>
            <View style={kit.inline}>
              <ZoneTag name={shop.zones?.name} />
              <PhoneLink value={shop.phone ?? shop.profiles?.phone} />
            </View>
          </View>
        </Section>

        <Section title={tr('الاشتراكات')} count={data.subs.length}>
          {data.subs.length === 0 ? <Empty icon="receipt-outline" title={tr('مفيش اشتراكات متسجّلة')} /> : null}
          {data.subs.map((x) => (
            <Row
              key={x.id}
              title={formatEgp(x.amount_egp)}
              badge={<Badge tone="none">{PAYMENT_METHOD_AR[x.method] ?? x.method}</Badge>}
              lines={[subscriptionPlanAr(x.with_relay), tr('من {0}', formatDate(x.starts_on)), tr('لحد {0}', formatDate(x.ends_on))]}
              onPress={() => setPayment({ id: x.id, what: tr('اشتراك {0}', formatDate(x.starts_on)) })}
            />
          ))}
        </Section>

        {data.own ? <OwnShop key={data.own.row?.shop_id ?? 'none'} shop={shop.id} own={data.own} onChanged={onChanged} /> : null}

        {data.staff.length ? (
          <Section title={tr('الموظفين')} count={data.staff.length}>
            {data.staff.map((e) => (
              <Row
                key={e.id}
                title={e.name}
                lines={[e.user_id ? tr('بيستخدم التطبيق') : tr('لسه مدخلش')]}
                meta={<PhoneLink value={e.phone} />}
                actions={<Btn small variant="danger" icon="person-remove-outline" title={tr('شيله')} onPress={() => setStaff(e)} />}
              />
            ))}
          </Section>
        ) : null}

        <Section title={tr('آخر الأوردرات')} count={data.orders.length}>
          {data.orders.length === 0 ? <Empty icon="file-tray-outline" title={tr('لسه مفيش أوردرات')} /> : null}
          {data.orders.map((o) => (
            <OrderRow key={o.id} o={o} now={now} onPress={() => onOpenOrder(o.id)} />
          ))}
        </Section>
        {shop.profiles?.phone ? <Btn variant="danger" icon="trash-outline" title={tr('امسح الحساب نهائيًا')} onPress={() => setErasing(true)} /> : null}
      </Page>
      {editing ? (
        <AccountSheet
          role="shop"
          start={{ id: shop.id, name: shop.name, phone: shop.profiles?.phone ?? '', zone: shop.zone_id, category: shop.category, address: shop.address_text }}
          onClose={() => setEditing(false)}
          onDone={onChanged}
        />
      ) : null}
      {erasing ? (
        <DeleteSheet
          {...eraseProps(shop.owner_id, shop.name)}
          onClose={() => setErasing(false)}
          onDone={() => {
            onChanged();
            onBack();
          }}
        />
      ) : null}
      {staff ? (
        <DeleteSheet
          title={tr('تشيل {0} من المحل؟', staff.name)}
          lines={tr('مش هيقدر يطلب طيارين باسم المحل تاني.')}
          yes={tr('أيوه، شيله')}
          run={() => deleteStaff(staff.id)}
          onClose={() => setStaff(null)}
          onDone={onChanged}
        />
      ) : null}
      {payment ? (
        <DeleteSheet
          title={tr('امسح {0}؟', payment.what)}
          lines={tr('امسحها بس لو اتسجّلت بالغلط. هتطلع من التقارير، وهيفضل مكتوب في سجل الإدارة إنك مسحتها.')}
          run={() => deletePayment('subscription', payment.id)}
          onClose={() => setPayment(null)}
          onDone={onChanged}
        />
      ) : null}
      <SubscriptionSheet
        key={recording ? 'open' : 'closed'}
        endsOn={data.subs[0]?.ends_on}
        withRelay={data.subs[0]?.with_relay}
        shop={{ id: shop.id, name: shop.name }}
        open={recording}
        onClose={() => setRecording(false)}
        onDone={onChanged}
      />
    </View>
  );
}
