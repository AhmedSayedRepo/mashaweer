import { colors, formatDate, InfoRow, Plate, glass } from '@mashaweer/mobile';
import { freeUntil, PAYMENT_METHOD_AR, cashLineAr, formatEgp, groupCash, minutesAgoAr, ratingAr, tr } from '@mashaweer/shared';
import { useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { deletePayment, endShift, setCourierStatus, type CourierDetail } from '../lib/data';
import { courierName } from '../lib/format';
import { AccountSheet, DeleteSheet, eraseProps } from '../ui/account';
import { DayPassSheet } from '../ui/forms';
import { LiveMap } from '../ui/LiveMap';
import { courierKind } from '../ui/mapModel';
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
import { COURIER_STATUS } from './AccountsScreen';
import { OrderRow } from './OrdersScreen';

export function CourierDetailScreen({
  data,
  today,
  now,
  error,
  onBack,
  onChanged,
  onOpenOrder,
  onOpenShop,
}: {
  data: CourierDetail | null;
  today: string;
  now: number;
  error?: boolean;
  onBack: () => void;
  onChanged: () => void;
  onOpenOrder: (id: string) => void;
  onOpenShop: (id: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState(false);
  const [actionError, setActionError] = useState('');
  const [editing, setEditing] = useState(false);
  const [erasing, setErasing] = useState(false);
  const [ending, setEnding] = useState(false);
  const [payment, setPayment] = useState<{ id: string; what: string } | null>(null);
  const c = data?.courier;

  if (!data || !c) {
    return (
      <View style={{ flex: 1, ...glass.page }}>
        <AppHeader title={tr('طيار')} onBack={onBack} />
        {!data && !error ? (
          <Spinner />
        ) : (
          <Page>
            <Note tone="warn">{error ? tr('مقدرناش نجيب بيانات الطيار.') : tr('الطيار ده مش موجود.')}</Note>
          </Page>
        )}
      </View>
    );
  }

  const name = courierName(c);
  const [label, tone] = COURIER_STATUS[c.status];
  const paidToday = data.passes.some((p) => p.pass_date === today);
  const free = c.status === 'approved' && !paidToday ? freeUntil(c.free_until, today, data.campaign) : null;
  const place = data.place;
  const kind = place && courierKind(place, now);
  // The licence is the courier's choice; the ID isn't.
  const docsOk = !!c.national_id_path;

  async function change(status: 'approved' | 'suspended') {
    setBusy(true);
    setActionError('');
    const err = await setCourierStatus(c!.id, status);
    setBusy(false);
    if (err) setActionError(err);
    onChanged();
  }

  return (
    <View style={{ flex: 1, ...glass.page }}>
      <AppHeader title={name} meta={c.zones?.name ?? undefined} onBack={onBack} action={c.profiles?.phone ? { icon: 'create-outline', label: tr('عدّل'), onPress: () => setEditing(true) } : undefined} />
      <Page>
        <View style={kit.inline}>
          <Badge tone={tone}>{label}</Badge>
          {c.status === 'approved' ? (
            <Badge tone={c.is_available ? 'ok' : 'none'}>{c.is_available ? tr('متاح دلوقتي') : tr('مش متاح')}</Badge>
          ) : null}
          {free ? (
            <Badge tone="ok">{tr('من غير رسوم لحد {0}', formatDate(free))}</Badge>
          ) : c.status === 'approved' ? (
            <Badge tone={paidToday ? 'ok' : 'warn'}>{paidToday ? tr('دفع النهارده') : tr('ما دفعش النهارده')}</Badge>
          ) : null}
        </View>
        {actionError ? <Note tone="bad">{actionError}</Note> : null}

        <View style={kit.inline}>
          {c.status !== 'approved' ? (
            <Btn
              grow
              icon="checkmark"
              title={tr('وافق على الطيار')}
              busy={busy}
              onPress={() => change('approved')}
            />
          ) : !paidToday && !free ? (
            <Btn grow icon="cash-outline" title={tr('سجّل رسوم النهارده')} onPress={() => setRecording(true)} />
          ) : null}
          {c.status === 'approved' && c.is_available ? (
            <Btn variant="quiet" icon="stop-circle-outline" title={tr('إنهاء الوردية')} onPress={() => setEnding(true)} />
          ) : null}
          {c.status === 'approved' ? (
            <Btn
              variant="danger"
              icon="pause-circle-outline"
              title={tr('أوقف')}
              busy={busy}
              onPress={() => change('suspended')}
            />
          ) : null}
        </View>

        {place && kind ? (
          <Section title={tr('مكان الطيار')}>
            <View style={{ padding: 16, gap: 10 }}>
              {kind.silent ? <Note tone="bad">{tr('في الوردية ومكانه مش واصل. كلّمه يفتح التطبيق.')}</Note> : null}
              <InfoRow label={tr('آخر مكان')}>{place.seen_at ? minutesAgoAr(place.seen_at, now) : tr('لسه مبعتش مكانه')}</InfoRow>
              {place.lat != null ? (
                <LiveMap
                  testID="courier-place"
                  label={tr('مكان الطيار على الخريطة')}
                  height={260}
                  couriers={[place]}
                  orders={[]}
                  now={now}
                />
              ) : null}
            </View>
          </Section>
        ) : null}

        {data.cash.length ? (
          <Section title={tr('فلوس معاه لسه ما اتسلمتش')} tone="warn">
            <View style={{ padding: 16, gap: 10 }}>
              {groupCash(data.cash, (r) => r.shop_id).map((g) => (
                <Pressable key={g.key} accessibilityRole="button" onPress={() => onOpenShop(g.key)} style={({ pressed }) => pressed && { opacity: 0.6 }}>
                  <Note tone="warn">{cashLineAr(g, now)}</Note>
                </Pressable>
              ))}
            </View>
          </Section>
        ) : null}

        <Section title={tr('بيانات الطيار')}>
          <View style={{ padding: 16, gap: 10 }}>
            {c.plate_number ? <Plate value={c.plate_number} /> : null}
            <InfoRow label={tr('تقييم العملاء')} testID="customer-rating">{data.rating ? ratingAr(data.rating.average, data.rating.ratings) : tr('مقدرناش نجيبه')}</InfoRow>
            <InfoRow label={tr('تقييم المحلات (آخر 20)')}>
              {data.shopRatings.length ? tr('{0} من 5', (data.shopRatings.reduce((n, r) => n + r.stars, 0) / data.shopRatings.length).toFixed(1)) : '—'}
            </InfoRow>
            <InfoRow label={tr('سجّل')}>{formatDate(c.created_at.slice(0, 10))}</InfoRow>
            <View style={kit.inline}>
              <ZoneTag name={c.zones?.name} />
              <PhoneLink value={c.profiles?.phone} />
            </View>
          </View>
        </Section>

        <Section title={tr('الأوراق')}>
          <View style={{ padding: 16, gap: 10 }}>
            {!docsOk ? <Note tone="warn">{tr('الطيار لسه ما رفعش صورة البطاقة.')}</Note> : null}
            <View style={kit.inline}>
              <Btn
                small
                variant="quiet"
                icon="card-outline"
                title={data.docs.nationalId ? tr('البطاقة') : tr('البطاقة: مش مرفوعة')}
                disabled={!data.docs.nationalId}
                onPress={() => data.docs.nationalId && Linking.openURL(data.docs.nationalId)}
              />
              <Btn
                small
                variant="quiet"
                icon="document-text-outline"
                title={data.docs.license ? tr('الرخصة') : tr('الرخصة (اختياري): مش مرفوعة')}
                disabled={!data.docs.license}
                onPress={() => data.docs.license && Linking.openURL(data.docs.license)}
              />
            </View>
          </View>
        </Section>

        {data.customerRatings.length ? (
          <Section title={tr('آخر تقييمات العملاء')} count={data.customerRatings.length}>
            {data.customerRatings.map((r) => (
              <Row
                key={r.order_id}
                title={tr('أوردر من {0}', r.orders?.shops?.name ?? tr('محل'))}
                badge={<Badge tone={r.stars >= 4 ? 'ok' : r.stars === 3 ? 'warn' : 'bad'}>{tr('{0} من 5', r.stars)}</Badge>}
                lines={[formatDate(r.created_at.slice(0, 10))]}
                onPress={() => onOpenOrder(r.order_id)}
              />
            ))}
          </Section>
        ) : null}

        {data.shopRatings.length ? (
          <Section title={tr('تقييمات المحلات')} count={data.shopRatings.length}>
            {data.shopRatings.map((r) => (
              <Row
                key={r.order_id}
                title={r.shops?.name ?? tr('محل')}
                badge={<Badge tone={r.stars >= 4 ? 'ok' : r.stars === 3 ? 'warn' : 'bad'}>{tr('{0} من 5', r.stars)}</Badge>}
                lines={[formatDate(r.created_at.slice(0, 10)), r.comment]}
                onPress={() => onOpenOrder(r.order_id)}
              />
            ))}
          </Section>
        ) : null}

        <Section title={tr('رسوم الأيام')} count={data.passes.length}>
          {data.passes.length === 0 ? <Empty icon="cash-outline" title={tr('مفيش رسوم متسجّلة')} /> : null}
          {data.passes.map((p) => (
            <Row
              key={p.id}
              title={formatDate(p.pass_date)}
              badge={<Badge tone="none">{PAYMENT_METHOD_AR[p.method] ?? p.method}</Badge>}
              lines={[formatEgp(p.amount_egp)]}
              onPress={() => setPayment({ id: p.id, what: tr('رسوم {0}', formatDate(p.pass_date)) })}
            />
          ))}
        </Section>

        <Section title={tr('آخر الأوردرات')} count={data.orders.length}>
          {data.orders.length === 0 ? <Empty icon="file-tray-outline" title={tr('لسه مفيش أوردرات')} /> : null}
          {data.orders.map((o) => (
            <OrderRow key={o.id} o={o} now={now} onPress={() => onOpenOrder(o.id)} />
          ))}
        </Section>
        {c.profiles?.phone ? <Btn variant="danger" icon="trash-outline" title={tr('امسح الحساب نهائيًا')} onPress={() => setErasing(true)} /> : null}
      </Page>
      {editing ? (
        <AccountSheet
          role="courier"
          start={{ id: c.id, name: c.profiles?.full_name ?? '', phone: c.profiles?.phone ?? '', zone: c.zone_id, plate: c.plate_number }}
          onClose={() => setEditing(false)}
          onDone={onChanged}
        />
      ) : null}
      {erasing ? (
        <DeleteSheet
          {...eraseProps(c.id, name)}
          onClose={() => setErasing(false)}
          onDone={() => {
            onChanged();
            onBack();
          }}
        />
      ) : null}
      {ending ? (
        <DeleteSheet
          title={tr('تنهي وردية {0}؟', name)}
          lines={tr('لو معاه فلوس لمحل، هتفضل مكتوبة عليه لحد ما المحل يأكّد إنه استلمها.')}
          yes={tr('أيوه، أنهي الوردية')}
          icon="stop-circle-outline"
          run={() => endShift(c.id)}
          onClose={() => setEnding(false)}
          onDone={onChanged}
        />
      ) : null}
      {payment ? (
        <DeleteSheet
          title={tr('امسح {0}؟', payment.what)}
          lines={tr('امسحها بس لو اتسجّلت بالغلط. هتطلع من التقارير، وهيفضل مكتوب في سجل الإدارة إنك مسحتها.')}
          run={() => deletePayment('day_pass', payment.id)}
          onClose={() => setPayment(null)}
          onDone={onChanged}
        />
      ) : null}
      <DayPassSheet
        courier={{ id: c.id, name }}
        open={recording}
        onClose={() => setRecording(false)}
        onDone={onChanged}
      />
    </View>
  );
}
