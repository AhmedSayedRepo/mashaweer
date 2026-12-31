import { callPhone, colors, formatDate, VersionLine, glass } from '@mashaweer/mobile';
import { cashLineAr, formatEgp, groupCash, loginCodeMessageAr, minutesAgoAr, whatsAppLink, tr } from '@mashaweer/shared';
import { requireOptionalNativeModule } from 'expo';
import { useState } from 'react';
import { Linking, Platform, View } from 'react-native';
import {
  deleteSignup,
  setCourierStatus,
  setShopStatus,
  setUserRole,
  type Courier,
  type Network,
  type Order,
  type Shop,
} from '../lib/data';
import { courierName, courierOptions, formatWeekday } from '../lib/format';
import { todayView } from '../lib/today';
import { AccountSheet, DeleteSheet } from '../ui/account';
import { AssignSheet, DayPassSheet, SubscriptionSheet } from '../ui/forms';
import {
  AppHeader,
  Badge,
  Btn,
  Empty,
  Fold,
  Folds,
  Heading,
  kit,
  LoadError,
  Note,
  Page,
  PhoneLink,
  Row,
  Section,
  Stats,
  ZoneTag,
} from '../ui/kit';

// An app installed before the clipboard was added gets this file in an update but not the module: there
// the copy button is left out.
const Clipboard =
  Platform.OS === 'web' || requireOptionalNativeModule('ExpoClipboard') ? (require('expo-clipboard') as typeof import('expo-clipboard')) : null;

export type TodayProps = {
  net: Network;
  now: number;
  error?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  onChanged: () => void;
  open: {
    shop: (id: string) => void;
    courier: (id: string) => void;
    order: (id: string) => void;
    /** `status`: the chip the list opens on. */
    accounts: (kind: 'shops' | 'couriers', status?: 'pending' | 'on') => void;
    /** The working orders, or the ones delivered on a day. */
    orders: (filter: 'open' | 'delivered', deliveredOn?: string) => void;
    /** The fees recorded today. */
    dayPasses: () => void;
    tab: (name: 'map') => void;
    /** Fee screenshots to decide. */
    transfers?: () => void;
  };
};

function CallShop({ order }: { order: Order }) {
  const phone = order.shops?.phone ?? order.shops?.profiles?.phone;
  return phone ? <Btn small variant="quiet" icon="call" title={tr('كلّم المحل')} onPress={() => callPhone(phone)} /> : null;
}

/** What needs the admin right now, most urgent first. */
export function TodayScreen({
  net,
  now,
  error,
  refreshing,
  onRefresh,
  onChanged,
  open,
}: TodayProps) {
  const v = todayView(net, now);
  const held = groupCash(net.cash, (r) => r.courier_id);
  const onShift = new Set(net.couriers.filter((c) => c.is_available).map((c) => c.id));
  // Someone is waiting on these this minute; the rest can be done any time today.
  const urgent = v.lost.length + v.unserved.length + v.stale.length + v.silent.length + net.logins.length + held.length;
  const follow = net.signups.length + v.pendingShops.length + v.pendingCouriers.length + v.unpaid.length + v.subsDue.length + v.unregistered.length;
  const [busy, setBusy] = useState<string | null>(null);
  const [subFor, setSubFor] = useState<Shop | null>(null);
  const [passFor, setPassFor] = useState<Courier | null>(null);
  const [assignFor, setAssignFor] = useState<Order | null>(null);
  const [accepting, setAccepting] = useState<Network['signups'][number] | null>(null);
  const [refusing, setRefusing] = useState<Network['signups'][number] | null>(null);
  const [actionError, setActionError] = useState('');
  const [copied, setCopied] = useState('');

  async function run(key: string, fn: () => Promise<string | null>) {
    setBusy(key);
    setActionError('');
    const err = await fn();
    setBusy(null);
    if (err) setActionError(err);
    onChanged();
  }

  return (
    <View style={{ flex: 1, ...glass.page }}>
      <AppHeader title={tr('النهارده')} meta={formatWeekday(net.today)} />
      <Page refreshing={refreshing} onRefresh={onRefresh}>
        <LoadError show={!!error} />
        <Stats
          compact
          items={[
            { label: tr('أوردرات شغالة'), short: tr('شغالة'), value: v.openOrders.length, onPress: () => open.orders('open') },
            { label: tr('اتسلّموا النهارده'), short: tr('اتسلّموا'), value: v.deliveredToday, onPress: () => open.orders('delivered', net.today) },
            { label: tr('طيارين متاحين'), value: v.available, total: v.approved.length, onPress: () => open.tab('map') },
            {
              label: tr('دفعوا رسوم النهارده'),
              short: tr('دفعوا الرسوم'),
              value: v.approved.length - v.unpaid.length - v.free,
              total: v.approved.length - v.free,
              onPress: open.dayPasses,
            },
            { label: tr('محلات مفعّلة'), value: v.activeShops, onPress: () => open.accounts('shops', 'on') },
            {
              label: tr('مستنيين موافقة'),
              short: tr('مستني موافقة'),
              value: v.pendingShops.length + v.pendingCouriers.length,
              onPress: () => open.accounts(v.pendingShops.length ? 'shops' : 'couriers', 'pending'),
            },
          ]}
        />

        {actionError ? <Note tone="bad">{actionError}</Note> : null}

        {net.feeTransfers > 0 && open.transfers ? (
          <Btn testID="open-fee-transfers" icon="swap-horizontal" title={tr('تحويلات رسوم مستنياك ({0})', net.feeTransfers)} onPress={open.transfers} />
        ) : null}

        {v.attention === 0 && held.length === 0 && !net.feeTransfers ? (
          <Section title={tr('محتاج تدخّل منك')}>
            <Empty title={tr('مفيش حاجة مستنياك دلوقتي')}>{tr('أي محل أو طيار يسجّل هيظهر هنا عشان توافق عليه، وكمان الأوردرات اللي محدش قبلها والاشتراكات اللي قربت تخلص.')}</Empty>
          </Section>
        ) : null}

        {urgent > 0 ? <Heading tone="bad">{tr('دلوقتي حالًا')}</Heading> : null}

        {v.lost.length > 0 ? (
          <Section
            title={tr('أوردرات طيارها مختفي من 5 دقايق')}
            count={v.lost.length}
            tone="bad"
            hint={tr('كلّمه الأول: موبايله فصل، أو من غير نت.')}
          >
            {v.lost.map((o) => (
              <Row
                key={o.id}
                testID="lost-order"
                title={o.shops?.name ?? tr('محل')}
                badge={<Badge tone="bad">{o.status === 'picked_up' ? tr('الأوردر معاه') : tr('رايح يستلم')}</Badge>}
                lines={[o.couriers ? courierName(o.couriers) : null, o.dropoff_address]}
                meta={<PhoneLink value={o.couriers?.profiles?.phone} />}
                onPress={() => open.order(o.id)}
                actions={
                  <Btn small icon="swap-horizontal" title={tr('حوّله لطيار تاني')} onPress={() => setAssignFor(o)} />
                }
              />
            ))}
          </Section>
        ) : null}

        {v.unserved.length > 0 ? (
          <Section
            title={tr('أوردرات مفيش طيار متاح ليها')}
            count={v.unserved.length}
            tone="bad"
            hint={tr('كلّم طيار يفتح الوردية، أو اديه لطيار بنفسك.')}
          >
            {v.unserved.map((o) => (
              <Row
                key={o.id}
                testID="unserved-order"
                title={o.shops?.name ?? tr('محل')}
                badge={<Badge tone="bad">{minutesAgoAr(o.requested_at, now)}</Badge>}
                lines={[
                  o.dropoff_address,
                  o.delivery_fee_egp != null ? tr('التوصيل {0}', formatEgp(o.delivery_fee_egp)) : null,
                ]}
                onPress={() => open.order(o.id)}
                actions={
                  <View style={kit.inline}>
                    <Btn small icon="bicycle" title={tr('اديه لطيار')} onPress={() => setAssignFor(o)} />
                    <CallShop order={o} />
                  </View>
                }
              />
            ))}
          </Section>
        ) : null}

        {v.stale.length > 0 ? (
          <Section
            title={tr('أوردرات محدش قبلها من 3 دقايق')}
            count={v.stale.length}
            tone="bad"
            hint={tr('كلّم طيار قريب واديله الأوردر، أو كلّم المحل.')}
          >
            {v.stale.map((o) => (
              <Row
                key={o.id}
                testID="stale-order"
                title={o.shops?.name ?? tr('محل')}
                badge={<Badge tone="bad">{minutesAgoAr(o.requested_at, now)}</Badge>}
                lines={[
                  o.unserved ? tr('مفيش طيار متاح دلوقتي') : null,
                  o.dropoff_address,
                  o.delivery_fee_egp != null ? tr('التوصيل {0}', formatEgp(o.delivery_fee_egp)) : null,
                ]}
                onPress={() => open.order(o.id)}
                actions={
                  <View style={kit.inline}>
                    <Btn small icon="bicycle" title={tr('اديه لطيار')} onPress={() => setAssignFor(o)} />
                    <CallShop order={o} />
                  </View>
                }
              />
            ))}
          </Section>
        ) : null}

        {v.silent.length > 0 ? (
          <Section
            title={tr('طيارين في الوردية ومكانهم مش واصل')}
            count={v.silent.length}
            tone="bad"
            hint={tr('كلّمه يفتح التطبيق، ويتأكد من النت وإذن الموقع.')}
          >
            {v.silent.map((c) => (
              <Row
                key={c.id}
                testID="silent-courier"
                title={courierName(c)}
                lines={[
                  c.courier_locations
                    ? tr('آخر مكان وصل {0}', minutesAgoAr(c.courier_locations.updated_at, now))
                    : tr('مكانه ما وصلش خالص'),
                ]}
                meta={<PhoneLink value={c.profiles?.phone} />}
                onPress={() => open.courier(c.id)}
              />
            ))}
          </Section>
        ) : null}

        {net.logins.length > 0 ? (
          <Section
            title={tr('مستنيين كود الدخول')}
            count={net.logins.length}
            hint={tr('ابعت الكود للرقم ده بس. أي رقم تاني يطلبه، متديهوش.')}
          >
            {net.logins.map((l) => (
              <Row
                key={l.phone}
                testID="login-code"
                kind={l.role === 'shop' ? tr('محل') : l.role === 'courier' ? tr('طيار') : tr('جديد')}
                title={l.name || tr('رقم جديد')}
                lines={[tr('الكود {0}', l.code), tr('اتطلب {0}', minutesAgoAr(l.created_at, now))]}
                meta={<PhoneLink value={l.phone} />}
                actions={
                  <>
                    {Clipboard ? (
                      <Btn
                        small
                        variant="quiet"
                        testID="copy-code"
                        icon={copied === l.code ? 'checkmark' : 'copy-outline'}
                        title={copied === l.code ? tr('اتنسخ') : tr('انسخ الكود')}
                        onPress={() => {
                          Clipboard.setStringAsync(l.code).then(
                            () => setCopied(l.code),
                            () => setActionError(tr('الكود ما اتنسخش.')),
                          );
                        }}
                      />
                    ) : null}
                    <Btn
                      small
                      icon="logo-whatsapp"
                      title={tr('ابعته واتساب')}
                      onPress={() => {
                        Linking.openURL(whatsAppLink(l.phone, loginCodeMessageAr(l.code, l.name))).catch(() =>
                          setActionError(tr('واتساب مش متسطّب على الموبايل ده.')),
                        );
                      }}
                    />
                  </>
                }
              />
            ))}
          </Section>
        ) : null}

        {held.length > 0 ? (
          <Section
            title={tr('فلوس لسه ما اتسلمتش')}
            count={held.length}
            tone="warn"
            hint={tr('المجموع {0}. بتتشال أول ما المحل يدوس «استلمت الفلوس».', formatEgp(held.reduce((n, g) => n + g.total, 0)))}
          >
            {held.map((g) => (
              <Row
                key={g.key}
                testID="held-cash"
                title={g.rows[0]!.courier_name || tr('من غير اسم')}
                badge={<Badge tone="warn">{formatEgp(g.total)}</Badge>}
                lines={[
                  ...groupCash(g.rows, (r) => r.shop_id).map((s) => cashLineAr(s, now)),
                  onShift.has(g.key) ? null : tr('خارج الوردية'),
                ]}
                onPress={() => open.courier(g.key)}
              />
            ))}
          </Section>
        ) : null}

        {net.late.length > 0 ? (
          <Folds>
            <Fold title={tr('تأخيرات المطاعم (آخر 30 يوم)')} count={net.late.length}>
              {net.late.map((l) => (
                <Row
                  key={l.order_id}
                  testID="late-order"
                  title={l.courier_name || tr('من غير اسم')}
                  badge={<Badge tone={l.warning ? 'warn' : 'bad'}>{l.warning ? tr('تحذير') : tr('خصم {0}', formatEgp(l.amount_egp))}</Badge>}
                  lines={[tr('{0}، {1} دقيقة', l.shop_name, l.minutes), l.arrival_known ? null : tr('وصوله للمطعم مش متسجّل'), minutesAgoAr(l.delivered_at, now)]}
                  onPress={() => open.courier(l.courier_id)}
                />
              ))}
            </Fold>
          </Folds>
        ) : null}

        {follow > 0 ? (
          <>
            <Heading>{tr('متابعة على مهلك')}</Heading>
            <Folds>
              {net.signups.length > 0 ? (
                <Fold title={tr('طلبات من صفحة الموقع')} count={net.signups.length} hint={tr('كلّمهم الأول. بعد القبول يدخلوا بنفس الرقم.')}>
                  {net.signups.map((r) => (
                    <Row
                      key={r.id}
                      kind={r.role === 'shop' ? tr('محل') : tr('طيار')}
                      title={r.name}
                      lines={[r.area || null, r.plate_number ? tr('لوحة {0}', r.plate_number) : null]}
                      meta={<PhoneLink value={r.phone} />}
                      actions={
                        <>
                          <Btn small icon="checkmark" title={tr('اقبل')} onPress={() => setAccepting(r)} />
                          <Btn small variant="danger" title={tr('ارفض')} onPress={() => setRefusing(r)} />
                        </>
                      }
                    />
                  ))}
                </Fold>
              ) : null}
              {v.pendingShops.length + v.pendingCouriers.length > 0 ? (
                <Fold title={tr('مستنيين موافقتك')} count={v.pendingShops.length + v.pendingCouriers.length}>
                  {v.pendingShops.map((s) => (
                    <Row
                      key={s.id}
                      kind={tr('محل')}
                      title={s.name}
                      lines={[s.category, s.address_text]}
                      meta={
                        <>
                          <ZoneTag name={s.zones?.name} />
                          <PhoneLink value={s.profiles?.phone} />
                        </>
                      }
                      onPress={() => open.shop(s.id)}
                      actions={
                        <Btn
                          small
                          icon="checkmark"
                          title={tr('فعّل المحل')}
                          busy={busy === s.id}
                          onPress={() => run(s.id, () => setShopStatus(s.id, 'active'))}
                        />
                      }
                    />
                  ))}
                  {v.pendingCouriers.map((c) => {
                    const docsOk = !!c.national_id_path;
                    return (
                      <Row
                        key={c.id}
                        kind={tr('طيار')}
                        title={courierName(c)}
                        badge={
                          <Badge tone={docsOk ? 'ok' : 'warn'}>{docsOk ? tr('الأوراق كاملة') : tr('الأوراق ناقصة')}</Badge>
                        }
                        lines={[c.plate_number ? tr('لوحة {0}', c.plate_number) : null]}
                        meta={
                          <>
                            <ZoneTag name={c.zones?.name} />
                            <PhoneLink value={c.profiles?.phone} />
                          </>
                        }
                        onPress={() => open.courier(c.id)}
                        actions={
                          <Btn
                            small
                            icon="checkmark"
                            title={tr('وافق على الطيار')}
                            busy={busy === c.id}
                            onPress={() => run(c.id, () => setCourierStatus(c.id, 'approved'))}
                          />
                        }
                      />
                    );
                  })}
                </Fold>
              ) : null}
              {v.unpaid.length > 0 ? (
                <Fold title={tr('لسه ما دفعوش رسوم النهارده')} count={v.unpaid.length} tone="warn">
                  {v.unpaid.map((c) => (
                    <Row
                      key={c.id}
                      title={courierName(c)}
                      lines={[c.plate_number ? tr('لوحة {0}', c.plate_number) : null]}
                      meta={
                        <>
                          <ZoneTag name={c.zones?.name} />
                          <PhoneLink value={c.profiles?.phone} />
                        </>
                      }
                      onPress={() => open.courier(c.id)}
                      actions={
                        <Btn
                          small
                          variant="quiet"
                          icon="cash-outline"
                          title={tr('سجّل الرسوم')}
                          onPress={() => setPassFor(c)}
                        />
                      }
                    />
                  ))}
                </Fold>
              ) : null}
              {v.subsDue.length > 0 ? (
                <Fold title={tr('اشتراكات محتاجة تجديد')} count={v.subsDue.length} tone="warn">
                  {v.subsDue.map(({ shop: s, sub }) => (
                    <Row
                      key={s.id}
                      title={s.name}
                      badge={<Badge tone={sub.tone}>{sub.label}</Badge>}
                      meta={
                        <>
                          <ZoneTag name={s.zones?.name} />
                          <PhoneLink value={s.profiles?.phone} />
                        </>
                      }
                      onPress={() => open.shop(s.id)}
                      actions={
                        <Btn
                          small
                          variant="quiet"
                          icon="receipt-outline"
                          title={tr('سجّل اشتراك')}
                          onPress={() => setSubFor(s)}
                        />
                      }
                    />
                  ))}
                </Fold>
              ) : null}
              {v.unregistered.length > 0 ? (
                <Fold
                  title={tr('حسابات دخلت ومسجّلتش')}
                  count={v.unregistered.length}
                  hint={tr('غالبًا فتحوا التطبيق الغلط. غيّر نوع الحساب لو محتاج.')}
                >
                  {v.unregistered.map((p) => (
                    <Row
                      key={p.id}
                      kind={p.role === 'shop' ? tr('محل') : tr('طيار')}
                      title={tr('دخل {0}', formatDate(p.created_at.slice(0, 10)))}
                      meta={<PhoneLink value={p.phone} />}
                      actions={
                        <View style={kit.inline}>
                          {p.role === 'shop' ? (
                            <Btn
                              small
                              variant="quiet"
                              icon="bicycle"
                              title={tr('خليه طيار')}
                              busy={busy === p.id}
                              onPress={() => run(p.id, () => setUserRole(p.id, 'courier'))}
                            />
                          ) : (
                            <Btn
                              small
                              variant="quiet"
                              icon="storefront-outline"
                              title={tr('خليه محل')}
                              busy={busy === p.id}
                              onPress={() => run(p.id, () => setUserRole(p.id, 'shop'))}
                            />
                          )}
                        </View>
                      }
                    />
                  ))}
                </Fold>
              ) : null}
            </Folds>
          </>
        ) : null}
        <VersionLine />
      </Page>

      {accepting ? (
        <AccountSheet role={accepting.role === 'courier' ? 'courier' : 'shop'} request={accepting} onClose={() => setAccepting(null)} onDone={onChanged} />
      ) : null}
      {refusing ? (
        <DeleteSheet
          title={tr('ترفض طلب {0}؟', refusing.name)}
          lines={tr('الطلب والرقم هيتمسحوا. يقدر يبعت طلب تاني من صفحة الموقع.')}
          yes={tr('أيوه، ارفض')}
          run={() => deleteSignup(refusing.id)}
          onClose={() => setRefusing(null)}
          onDone={onChanged}
        />
      ) : null}
      <SubscriptionSheet
        key={`sub-${subFor?.id ?? ''}`}
        shop={subFor}
        endsOn={subFor ? net.latestSub.get(subFor.id) : undefined}
        withRelay={subFor ? net.relayPlan.has(subFor.id) : false}
        open={!!subFor}
        onClose={() => setSubFor(null)}
        onDone={onChanged}
      />
      <DayPassSheet
        key={`pass-${passFor?.id ?? ''}`}
        courier={passFor && { id: passFor.id, name: courierName(passFor) }}
        open={!!passFor}
        onClose={() => setPassFor(null)}
        onDone={onChanged}
      />
      <AssignSheet
        key={`assign-${assignFor?.id ?? ''}`}
        order={assignFor && { id: assignFor.id, title: assignFor.shops?.name ?? '', from: assignFor.courier_id }}
        options={courierOptions(net)}
        open={!!assignFor}
        onClose={() => setAssignFor(null)}
        onDone={onChanged}
      />
    </View>
  );
}
