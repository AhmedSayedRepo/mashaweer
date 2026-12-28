import Ionicons from '@expo/vector-icons/Ionicons';
import { formatDate, colors, font, fontSize, radius, space, glass } from '@mashaweer/mobile';
import { freeUntil, toWesternDigits, tr } from '@mashaweer/shared';
import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { deleteInvite, type Courier, type Network, type Shop } from '../lib/data';
import { courierName, subscriptionView, type Tone } from '../lib/format';
import { AccountSheet, DeleteSheet } from '../ui/account';
import {
  AppHeader,
  Badge,
  Chips,
  Empty,
  LoadError,
  Page,
  PhoneLink,
  Row,
  Section,
  Segmented,
  ZoneTag,
} from '../ui/kit';

export const SHOP_STATUS: Record<Shop['status'], [string, Tone]> = {
  pending: [tr('مستني موافقة'), 'warn'],
  active: [tr('مفعّل'), 'ok'],
  suspended: [tr('موقوف'), 'bad'],
};
export const COURIER_STATUS: Record<Courier['status'], [string, Tone]> = {
  pending: [tr('مستني موافقة'), 'warn'],
  approved: [tr('متوافق عليه'), 'ok'],
  suspended: [tr('موقوف'), 'bad'],
};

type Kind = 'shops' | 'couriers';
type StatusFilter = 'all' | 'pending' | 'on' | 'suspended';

function matches(text: string, q: string) {
  return text.toLowerCase().includes(q);
}

/** Shops and couriers in one place: search, filter by status, open one to act on it. */
export function AccountsScreen({
  net,
  error,
  refreshing,
  onRefresh,
  onOpenShop,
  onOpenCourier,
  initialKind = 'shops',
  initialStatus = 'all',
}: {
  net: Network;
  error?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  onOpenShop: (id: string) => void;
  onOpenCourier: (id: string) => void;
  initialKind?: Kind;
  initialStatus?: StatusFilter;
}) {
  const [kind, setKind] = useState<Kind>(initialKind);
  const [status, setStatus] = useState<StatusFilter>(initialStatus);
  const [query, setQuery] = useState('');
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<Network['invites'][number] | null>(null);
  const role = kind === 'shops' ? 'shop' : 'courier';
  const waiting = net.invites.filter((i) => i.role === role);
  const q = toWesternDigits(query.trim().toLowerCase());

  const shopOn = (s: Shop) =>
    status === 'all' ||
    (status === 'pending' && s.status === 'pending') ||
    (status === 'on' && s.status === 'active') ||
    (status === 'suspended' && s.status === 'suspended');
  const courierOn = (c: Courier) =>
    status === 'all' ||
    (status === 'pending' && c.status === 'pending') ||
    (status === 'on' && c.status === 'approved') ||
    (status === 'suspended' && c.status === 'suspended');

  const shops = net.shops.filter(
    (s) =>
      shopOn(s) &&
      (!q ||
        matches(`${s.name} ${s.category} ${s.address_text} ${s.phone ?? ''} ${s.profiles?.phone ?? ''}`, q)),
  );
  const couriers = net.couriers.filter(
    (c) =>
      courierOn(c) &&
      (!q || matches(`${c.profiles?.full_name ?? ''} ${c.plate_number ?? ''} ${c.profiles?.phone ?? ''}`, q)),
  );

  const counts = kind === 'shops' ? net.shops.map((s) => s.status) : net.couriers.map((c) => c.status);
  const n = (f: StatusFilter) =>
    f === 'all'
      ? counts.length
      : counts.filter((s) => (f === 'on' ? s === 'active' || s === 'approved' : s === f)).length;

  return (
    <View style={{ flex: 1, ...glass.page }}>
      <AppHeader
        title={tr('الحسابات')}
        meta={tr('المحلات والطيارين')}
        action={{ icon: 'add', label: kind === 'shops' ? tr('ضيف محل') : tr('ضيف طيار'), onPress: () => setAdding(true) }}
      />
      <Page refreshing={refreshing} onRefresh={onRefresh}>
        <LoadError show={!!error} />
        <Segmented
          value={kind}
          onChange={(k) => {
            setKind(k);
            setStatus('all');
          }}
          options={[
            { value: 'shops', label: tr('المحلات'), count: net.shops.length },
            { value: 'couriers', label: tr('الطيارين'), count: net.couriers.length },
          ]}
        />
        <View style={s.search}>
          <Ionicons name="search" size={18} color={colors.muted} />
          <TextInput
            accessibilityLabel={tr('دوّر')}
            placeholder={kind === 'shops' ? tr('دوّر باسم المحل أو الرقم') : tr('دوّر باسم الطيار أو اللوحة أو الرقم')}
            placeholderTextColor={colors.muted}
            value={query}
            onChangeText={setQuery}
            style={s.searchInput}
          />
        </View>
        <Chips
          value={status}
          onChange={setStatus}
          options={[
            { value: 'all', label: tr('الكل'), count: n('all') },
            { value: 'pending', label: tr('مستني موافقة'), count: n('pending') },
            { value: 'on', label: kind === 'shops' ? tr('مفعّل') : tr('متوافق عليه'), count: n('on') },
            { value: 'suspended', label: tr('موقوف'), count: n('suspended') },
          ]}
        />

        {kind === 'shops' ? (
          <Section title={tr('المحلات')} count={shops.length}>
            {shops.length === 0 ? <Empty icon="storefront-outline" title={tr('مفيش محلات هنا')} /> : null}
            {shops.map((sh) => {
              const [label, tone] = SHOP_STATUS[sh.status];
              const sub =
                sh.status === 'active' ? subscriptionView(net.latestSub.get(sh.id), net.today) : null;
              return (
                <Row
                  key={sh.id}
                  title={sh.name}
                  badge={<Badge tone={tone}>{label}</Badge>}
                  lines={[sh.category, sub ? tr('الاشتراك: {0}{1}', sub.label, net.relayPlan.has(sh.id) ? tr(' (مع Relay)') : '') : null]}
                  meta={
                    <>
                      <ZoneTag name={sh.zones?.name} />
                      <PhoneLink value={sh.phone ?? sh.profiles?.phone} />
                    </>
                  }
                  onPress={() => onOpenShop(sh.id)}
                />
              );
            })}
          </Section>
        ) : (
          <Section title={tr('الطيارين')} count={couriers.length}>
            {couriers.length === 0 ? <Empty icon="bicycle" title={tr('مفيش طيارين هنا')} /> : null}
            {couriers.map((c) => {
              const [label, tone] = COURIER_STATUS[c.status];
              const approved = c.status === 'approved';
              return (
                <Row
                  key={c.id}
                  title={courierName(c)}
                  badge={<Badge tone={tone}>{label}</Badge>}
                  lines={[
                    [
                      c.plate_number ? tr('لوحة {0}', c.plate_number) : null,
                      approved ? (c.is_available ? tr('متاح دلوقتي') : tr('مش متاح')) : null,
                    ]
                      .filter(Boolean)
                      .join(tr('، ')),
                    approved
                      ? net.paidToday.has(c.id)
                        ? tr('دفع رسوم النهارده')
                        : freeUntil(c.free_until, net.today, net.campaign)
                          ? tr('من غير رسوم لحد {0}', formatDate(c.free_until!))
                          : tr('لسه ما دفعش رسوم النهارده')
                      : null,
                  ]}
                  meta={
                    <>
                      <ZoneTag name={c.zones?.name} />
                      <PhoneLink value={c.profiles?.phone} />
                    </>
                  }
                  onPress={() => onOpenCourier(c.id)}
                />
              );
            })}
          </Section>
        )}
        {waiting.length ? (
          <Section title={tr('مستنيين أول دخول')} count={waiting.length}>
            {waiting.map((i) => (
              <Row
                key={i.id}
                title={i.name}
                lines={[tr('دوس عليه لو ضفته بالغلط')]}
                meta={
                  <>
                    <ZoneTag name={i.zones?.name} />
                    <PhoneLink value={i.phone} />
                  </>
                }
                onPress={() => setRemoving(i)}
              />
            ))}
          </Section>
        ) : null}
      </Page>
      {adding ? <AccountSheet role={role} onClose={() => setAdding(false)} onDone={() => onRefresh?.()} /> : null}
      {removing ? (
        <DeleteSheet
          title={tr('شيل {0}؟', removing.name)}
          lines={tr('الرقم ده مش هيبقى متضاف. تقدر تضيفه تاني في أي وقت.')}
          run={() => deleteInvite(removing.id)}
          onClose={() => setRemoving(null)}
          onDone={() => onRefresh?.()}
        />
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    paddingHorizontal: space[3],
  },
  searchInput: { flex: 1, minHeight: 46, fontFamily: font.regular, fontSize: fontSize.lg, color: colors.ink },
});
