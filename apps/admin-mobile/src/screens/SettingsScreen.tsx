import { askSheet, colors, formatDate, QrCode, radius, space, useAutoRefresh, useRelayPairing, glass } from '@mashaweer/mobile';
import { cairoToday, minutesAgoAr, toWesternDigits, tr, type AutoLogout } from '@mashaweer/shared';
import { useState } from 'react';
import { Linking, View } from 'react-native';
import { amountOf, makeAdminRelayTicket, removeAdminRelay, saveCourierPayTo } from '../lib/fees';
import { setLaunchCampaign, clearMail, deleteZone, saveAutoLogout, saveAutomations, saveDeliveryRules, saveDeliverySla, saveMail, saveSettings, testMail, type SettingsData, type Zone } from '../lib/data';
import { DeleteSheet } from '../ui/account';
import { AppHeader, Badge, Btn, Input, LoadError, Muted, Note, Page, Row, Section, Spinner, SwitchRow } from '../ui/kit';

const APP_NAME: Record<string, string> = { shop: tr('تطبيق المحل'), courier: tr('تطبيق الطيار'), 'admin-mobile': tr('تطبيق الأدمن') };

const num = (v: string) => (v.trim() ? Number(toWesternDigits(v).replace('٫', '.').replace(',', '.')) : NaN);

/** The numbers dispatch works with, the delivery code, the zones, and the newest APKs. */
export function SettingsScreen({
  data,
  error,
  refreshing,
  onRefresh,
  onChanged,
  onOpenZone,
}: {
  data: SettingsData | null;
  error?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  onChanged: () => void;
  onOpenZone: (id: string) => void;
}) {
  const [removing, setRemoving] = useState<Zone | null>(null);
  return (
    <View style={{ flex: 1, ...glass.page }}>
      <AppHeader title={tr('الإعدادات')} meta={tr('توزيع الأوردرات، اللي بيحصل لوحده، والمناطق')} />
      <Page refreshing={refreshing} onRefresh={onRefresh}>
        <LoadError show={!!error} />
        {!data ? (
          error ? null : <Spinner />
        ) : (
          <>
            {data.campaign ? <LaunchCampaign saved={data.campaign} onChanged={onChanged} /> : null}
            {/* Keyed by the saved values: a reload keeps what is being typed until the saved values change. */}
            <Dispatch key={JSON.stringify([data.settings, data.messages])} saved={data.settings} messages={data.messages} onSaved={onChanged} />
            <DeliveryRules key={JSON.stringify(data.delivery)} saved={data.delivery} onSaved={onChanged} />
            <DeliverySla key={data.sla} saved={data.sla} onSaved={onChanged} />
            <Automations key={JSON.stringify(data.automations)} saved={data.automations} onSaved={onChanged} />
            {data.autoLogout ? <AutoLogoutSettings key={JSON.stringify(data.autoLogout)} saved={data.autoLogout} onSaved={onChanged} /> : null}
            {data.transfer ? <FeeTransferSettings key={`${data.transfer.fee}|${data.transfer.number}|${data.transfer.link}`} saved={data.transfer} onSaved={onChanged} /> : null}
            {data.transfer ? <AdminRelay link={data.transfer.relay} onChanged={onChanged} /> : null}
            {data.mail ? <Mail key={JSON.stringify(data.mail)} saved={data.mail} onSaved={onChanged} /> : null}
            <Section title={tr('المناطق')} count={data.zones.length}>
              {data.zones.map((z) => (
                <Row
                  key={z.id}
                  title={z.name}
                  badge={<Badge tone={z.is_active ? 'ok' : 'none'}>{z.is_active ? tr('مفتوحة للتسجيل') : tr('مقفولة للتسجيل')}</Badge>}
                  lines={[tr('{0} محل، {1} طيار', z.shops, z.couriers), !z.boundary && tr('من غير حدود'), z.shops_outside > 0 && tr('{0} محل برا الحدود', z.shops_outside)]}
                  onPress={() => onOpenZone(z.id)}
                  actions={z.shops + z.couriers === 0 ? <Btn small variant="danger" icon="trash-outline" title={tr('امسح المنطقة')} onPress={() => setRemoving(z)} /> : null}
                />
              ))}
              <View style={{ padding: space[4] }}>
                <Btn icon="add" title={tr('ضيف منطقة')} onPress={() => onOpenZone('new')} />
              </View>
            </Section>
            <Section title={tr('التطبيقات')} hint={tr('آخر نسخة لأندرويد. بتتغير لوحدها مع كل نسخة جديدة. تطبيق الأدمن بيظهر هنا بس، مش في صفحة الموقع.')}>
              {data.apps.length === 0 ? (
                <View style={{ padding: space[4] }}>
                  <Muted>{tr('مفيش نسخ متسجّلة لسه. أول نسخة جديدة هتظهر هنا.')}</Muted>
                </View>
              ) : null}
              {data.apps.map((a) => (
                <Row
                  key={a.app}
                  title={APP_NAME[a.app] ?? a.app}
                  lines={[tr('نسخة {0} ({1})', a.version, a.build), tr('نزلت {0}', formatDate(cairoToday(new Date(a.created_at))))]}
                  actions={<Btn small variant="quiet" icon="download-outline" title={tr('نزّل')} onPress={() => void Linking.openURL(a.url).catch(() => {})} />}
                />
              ))}
            </Section>
          </>
        )}
      </Page>
      {removing ? (
        <DeleteSheet
          title={tr('امسح {0}؟', removing.name)}
          lines={tr('المنطقة هتتمسح. المسح مبيرجعش.')}
          run={() => deleteZone(removing.id)}
          onClose={() => setRemoving(null)}
          onDone={onChanged}
        />
      ) : null}
    </View>
  );
}

/** Starts or stops the launch campaign, after asking once more. */
function LaunchCampaign({ saved, onChanged }: { saved: NonNullable<SettingsData['campaign']>; onChanged: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function change() {
    const sure = await askSheet(
      saved.on
        ? { icon: 'pause-circle', title: tr('توقف حملة الانطلاق؟'), lines: [tr('من دلوقتي كل الطيارين هيدفعوا رسوم الوردية، حتى اللي في الأسبوعين المجانيين. لو فعّلتها تاني، اللي فاضله أيام يكمّلها.')], ok: tr('أيوه، وقّفها'), later: tr('لأ') }
        : { icon: 'rocket', title: tr('تفعّل حملة الانطلاق؟'), lines: [tr('أي طيار توافق عليه من دلوقتي ياخد أول 14 يوم من غير رسوم. اللي وافقت عليهم قبل كده مالهمش.')], ok: tr('أيوه، فعّلها'), later: tr('لأ') },
    );
    if (!sure) return;
    setBusy(true);
    setError('');
    const err = await setLaunchCampaign(!saved.on);
    setBusy(false);
    if (err) return setError(err);
    onChanged();
  }

  return (
    <Section title={tr('حملة الانطلاق')}>
      <View style={{ padding: space[4], gap: space[3] }}>
        <Note tone={saved.on ? 'ok' : 'info'}>
          {saved.on ? tr('الحملة شغالة: أي طيار توافق عليه من دلوقتي ياخد أول 14 يوم من غير رسوم الوردية.') : tr('لسه في مرحلة التجربة: مفيش أيام مجانية، والطيارين بيدفعوا رسوم الوردية عادي.')}
        </Note>
        {saved.on && saved.free > 0 ? <Muted>{tr('طيارين في الأسبوعين المجانيين دلوقتي: {0}.', saved.free)}</Muted> : null}
        {error ? <Note tone="bad">{error}</Note> : null}
        <Btn testID="launch-campaign" variant={saved.on ? 'quiet' : 'primary'} icon={saved.on ? 'pause-circle-outline' : 'rocket-outline'} title={saved.on ? tr('وقّف الحملة') : tr('فعّل حملة الانطلاق')} busy={busy} onPress={change} />
      </View>
    </Section>
  );
}

/** Saves one form, and says how it went under its button. */
function useSave(onSaved: () => void) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ tone: 'ok' | 'bad'; text: string } | null>(null);
  async function save(run: () => Promise<string | null>) {
    setBusy(true);
    setResult(null);
    const error = await run();
    setBusy(false);
    setResult(error ? { tone: 'bad', text: error } : { tone: 'ok', text: tr('اتحفظ، واشتغل من دلوقتي.') });
    if (!error) onSaved();
  }
  return { busy, result, save, fail: (text: string) => setResult({ tone: 'bad', text }) };
}

function Dispatch({ saved, messages, onSaved }: { saved: SettingsData['settings']; messages: boolean; onSaved: () => void }) {
  const [radius, setRadius] = useState(String(saved.radius / 1000));
  const [wait, setWait] = useState(String(saved.wait / 60));
  const [wide, setWide] = useState(String(saved.wide / 1000));
  const [code, setCode] = useState(saved.code);
  const form = useSave(onSaved);

  function submit() {
    const p = { radiusKm: num(radius), waitMin: num(wait), wideKm: num(wide), code };
    if ([p.radiusKm, p.waitMin, p.wideKm].some((n) => !(n >= 0.5))) return form.fail(tr('كمّل الأرقام. أقل حاجة نص.'));
    form.save(() => saveSettings(p));
  }

  return (
    <Section title={tr('توزيع الأوردرات')} hint={tr('الأوردر بيروح الأول للطيارين القريبين من المحل. لو محدش قبله في المدة اللي هنا، بيوصل للأبعد. طيار من غير GPS شغال بيشوف كل أوردرات منطقته.')}>
      <View style={{ padding: space[4], gap: space[3] }}>
        <Input label={tr('الدايرة الأولى (كم)')} value={radius} onChange={setRadius} keyboardType="decimal-pad" max={5} />
        <Input label={tr('لو محدش قبل بعد (دقيقة)')} value={wait} onChange={setWait} keyboardType="decimal-pad" max={5} />
        <Input label={tr('تكبر لـ (كم)')} value={wide} onChange={setWide} keyboardType="decimal-pad" max={5} />
        {messages ? (
          <SwitchRow
            title={tr('كود التسليم')}
            hint={tr('الطيار ميقدرش يسجّل إن الأوردر اتسلّم غير بكود من 4 أرقام مع العميل. العميل بيشوفه في لينك المتابعة، والمحل بيشوفه في الأوردر.')}
            value={code}
            onChange={setCode}
          />
        ) : null}
        {form.result ? <Note tone={form.result.tone}>{form.result.text}</Note> : null}
        <Btn title={tr('احفظ التوزيع')} busy={form.busy} onPress={submit} />
      </View>
    </Section>
  );
}

/** What a delivery costs, and which orders one courier may carry together. */
function DeliveryRules({ saved, onSaved }: { saved: SettingsData['delivery']; onSaved: () => void }) {
  const [auto, setAuto] = useState(saved.auto);
  const [fixed, setFixed] = useState(String(saved.fixed));
  const [full, setFull] = useState(String(saved.full));
  const [span, setSpan] = useState(String(saved.span / 1000));
  const [min, setMin] = useState(String(saved.min));
  const [restaurant, setRestaurant] = useState(String(saved.restaurant));
  const [range, setRange] = useState(String(saved.range / 1000));
  const [lateCut, setLateCut] = useState(String(saved.lateCut));
  const [lateMin, setLateMin] = useState(String(saved.lateMin));
  const form = useSave(onSaved);

  function submit() {
    const p = { auto, fixed: num(fixed), full: num(full), span: num(span) * 1000, min: num(min), restaurant: num(restaurant), range: num(range) * 1000, lateCut: num(lateCut), lateMin: num(lateMin) };
    const sums = [p.fixed, p.min, p.restaurant, p.range];
    if (sums.some((n) => !(n >= 0)) || !(p.full >= 1) || !(p.span >= 500) || !(p.lateCut >= 0 && p.lateCut <= 100) || !(p.lateMin >= 0 && p.lateMin <= 240)) return form.fail(tr('كمّل الأرقام.'));
    form.save(() => saveDeliveryRules({ ...p, fixed: Math.round(p.fixed), full: Math.round(p.full), span: Math.round(p.span), min: Math.round(p.min), restaurant: Math.round(p.restaurant), range: Math.round(p.range), lateCut: Math.round(p.lateCut), lateMin: Math.round(p.lateMin) }));
  }

  return (
    <Section title={tr('رسوم التوصيل والطلعة')} hint={tr('الطيار ياخد لحد 5 أوردرات في الطلعة لو عملاءهم قريبين من بعض، وأوردر المطعم بيتوصّل لوحده.')}>
      <View style={{ padding: space[4], gap: space[3] }}>
        <SwitchRow
          title={tr('التوصيل بالمسافة')}
          hint={tr('سعر المشوار الطويل بيتقسم على طوله، وكل أوردر بياخد نصيبه حسب المسافة من المحل للعميل (خط مستقيم). لو مقفول، أو العنوان مش معروف على الخريطة، التوصيل بالسعر الثابت.')}
          value={auto}
          onChange={setAuto}
        />
        <Input label={tr('السعر الثابت (جنيه)')} value={fixed} onChange={setFixed} keyboardType="decimal-pad" max={5} />
        <Input label={tr('سعر المشوار الطويل (جنيه)')} value={full} onChange={setFull} keyboardType="decimal-pad" max={5} />
        <Input label={tr('طول المشوار الطويل (كم)')} value={span} onChange={setSpan} keyboardType="decimal-pad" max={5} />
        <Input label={tr('الحد الأدنى بالجنيه (0 = من غير)')} value={min} onChange={setMin} keyboardType="decimal-pad" max={5} />
        <Input label={tr('سعر توصيل المطعم (0 = زي الباقي)')} value={restaurant} onChange={setRestaurant} keyboardType="decimal-pad" max={5} />
        <Input label={tr('خصم تأخير المطعم، % من دليفري الأوردر (0 = من غير)')} value={lateCut} onChange={setLateCut} keyboardType="decimal-pad" max={3} />
        <Input label={tr('أوردر المطعم: وقت الطيار من غير انتظار الأكل لو عدّى كام دقيقة (0 = من غير خصم)')} value={lateMin} onChange={setLateMin} keyboardType="decimal-pad" max={3} />
        <Input label={tr('أبعد مسافة بين عملاء الطلعة بالكم (0 = من غير حد)')} value={range} onChange={setRange} keyboardType="decimal-pad" max={5} />
        {form.result ? <Note tone={form.result.tone}>{form.result.text}</Note> : null}
        <Btn testID="save-delivery" title={tr('احفظ التوصيل')} busy={form.busy} onPress={submit} />
      </View>
    </Section>
  );
}

/** The courier's fee paid by transfer: how much and where to. */
function FeeTransferSettings({ saved, onSaved }: { saved: NonNullable<SettingsData['transfer']>; onSaved: () => void }) {
  const [fee, setFee] = useState(String(saved.fee));
  const [number, setNumber] = useState(saved.number);
  const [link, setLink] = useState(saved.link);
  const form = useSave(onSaved);

  return (
    <Section title={tr('دفع الوردية بالتحويل')} hint={tr('من غير رقم، الطيار بيدفع للإدارة زي الأول. رسايل البنك بتاعة الحساب لازم توصل لموبايل Relay.')}>
      <View style={{ padding: space[4], gap: space[3] }}>
        <Input label={tr('رسوم اليوم (جنيه)')} value={fee} onChange={setFee} keyboardType="decimal-pad" max={7} />
        <Input label={tr('الرقم اللي الطيار يحوّل عليه')} value={number} onChange={setNumber} max={60} />
        <Input label={tr('لينك الدفع من إنستا باي (لو عندك)')} value={link} onChange={setLink} max={300} placeholder="https://" />
        {form.result ? <Note tone={form.result.tone}>{form.result.text}</Note> : null}
        <Btn testID="save-fee-settings" title={tr('احفظ الدفع')} busy={form.busy} onPress={() => form.save(() => saveCourierPayTo(amountOf(fee), number, link))} />
      </View>
    </Section>
  );
}

/** The admin's Relay, which confirms the fees. Linked with one press: no code to copy. */
function AdminRelay({ link, onChanged }: { link: NonNullable<SettingsData['transfer']>['relay']; onChanged: () => void }) {
  const pairing = useRelayPairing(makeAdminRelayTicket, link?.created_at, onChanged);
  // Coming back from Relay's page shows the new state.
  useAutoRefresh(onChanged);
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState('');

  async function unlink() {
    setRemoving(true);
    setError('');
    const err = await removeAdminRelay();
    setRemoving(false);
    if (err) return setError(err);
    pairing.hide();
    onChanged();
  }

  return (
    <Section title={tr('تأكيد التحويلات لوحدها')} hint={tr('رسوم الطيارين واشتراكات المحلات بتوصلك إنت. اربط Relay بتاعك عشان يطابق كل تحويل برسالة البنك.')}>
      <View style={{ padding: space[4], gap: space[3] }}>
        <Muted>{tr('مين بيربط: إنت للرسوم والاشتراكات. صاحب المحل، لو عايز، لتحويلات عملائه من تطبيق المحل. الطيار ما بيربطش حاجة.')}</Muted>
        {link ? (
          <Note tone={link.seen_at ? 'ok' : 'warn'}>
            {link.seen_at ? tr('Relay مربوط · آخر مراجعة {0}', minutesAgoAr(link.seen_at)) : tr('مستنيين أول مراجعة من Relay.')}
          </Note>
        ) : (
          <Note tone="warn">{tr('لسه مش مربوط: إنت بتأكد بإيدك.')}</Note>
        )}
        {error || pairing.error ? <Note tone="bad">{error || pairing.error}</Note> : null}
        {link?.seen_at ? null : pairing.qr ? (
          <>
            <Muted>{tr('افتح كاميرا الموبايل اللي داخل عليه Relay، ووجّهها على الكود.')}</Muted>
            <QrCode value={pairing.qr} label={tr('كود QR لربط Relay')} />
            <Muted>{tr('مرة واحدة، ولمدة 10 دقايق. هتظهر هناك صفحة «تربط مشاوير بحسابك؟».')}</Muted>
            <Btn testID="relay-hide-qr" variant="quiet" title={tr('اخفي الكود')} onPress={pairing.hide} />
          </>
        ) : (
          <>
            <Btn testID="relay-open" icon="link-outline" title={tr('اربط Relay')} busy={pairing.busy} onPress={() => void pairing.open()} />
            <Btn testID="relay-show-qr" variant="quiet" icon="qr-code-outline" title={tr('Relay على جهاز تاني؟ اعرض QR')} disabled={pairing.busy} onPress={() => void pairing.show()} />
          </>
        )}
        {link ? <Btn testID="relay-remove" variant="danger" title={tr('افصل Relay')} disabled={removing} onPress={() => void unlink()} /> : null}
      </View>
    </Section>
  );
}

function DeliverySla({ saved, onSaved }: { saved: number; onSaved: () => void }) {
  const [minutes, setMinutes] = useState(String(saved));
  const form = useSave(onSaved);

  function submit() {
    const n = num(minutes);
    if (!(n > 0)) return form.fail(tr('كمّل الأرقام.'));
    form.save(() => saveDeliverySla(Math.round(n)));
  }

  return (
    <Section title={tr('المهلة العادية لكل المحلات')} hint={tr('من وقت ما المحل يطلب طيار لحد ما العميل يستلم. أي محل من غير مهلة خاصة بيمشي عليها.')}>
      <View style={{ padding: space[4], gap: space[3] }}>
        <Input label={tr('المهلة (دقيقة)')} value={minutes} onChange={setMinutes} keyboardType="number-pad" max={3} />
        {form.result ? <Note tone={form.result.tone}>{form.result.text}</Note> : null}
        <Btn title={tr('احفظ المهلة')} busy={form.busy} onPress={submit} />
      </View>
    </Section>
  );
}

function Automations({ saved, onSaved }: { saved: SettingsData['automations']; onSaved: () => void }) {
  const [auto, setAuto] = useState(saved.auto);
  const [summary, setSummary] = useState(saved.summary);
  const [v, setV] = useState({ offer: String(saved.offer), accept: String(saved.accept), pickup: String(saved.pickup), delivery: String(saved.delivery) });
  const set = (k: keyof typeof v) => (x: string) => setV((old) => ({ ...old, [k]: x }));
  const form = useSave(onSaved);

  function submit() {
    const p = { auto, summary, offer: num(v.offer), accept: num(v.accept), pickup: num(v.pickup), delivery: num(v.delivery) };
    if ([p.offer, p.accept, p.pickup, p.delivery].some((n) => !(n > 0))) return form.fail(tr('كمّل الأرقام.'));
    form.save(() => saveAutomations(p));
  }

  return (
    <Section title={tr('بيحصل لوحده')} hint={tr('الأوردر المتأخر بيوصل بيه إشعار للمحل وللأدمن. وصاحب المحل بيوصله تذكير قبل ما اشتراكه يخلص بـ 5 أيام، وفي آخر يوم.')}>
      <View style={{ padding: space[4], gap: space[3] }}>
        <SwitchRow
          title={tr('الأوردر لأقرب طيار فاضي')}
          hint={tr('بيتعرض على أقرب طيار لوحده، ولو ما قبلش بيروح للي بعده، لحد 3 طيارين، وبعدهم لكل القريبين. لو مقفول، بيوصل لكل القريبين من الأول.')}
          value={auto}
          onChange={setAuto}
        />
        <SwitchRow title={tr('ملخص اليوم للمحلات')} hint={tr('إشعار لصاحب المحل الساعة 11 بالليل: اتسلّم كام، واتلغى كام، وفلوس التوصيل والطلبات.')} value={summary} onChange={setSummary} />
        <Input label={tr('وقت كل طيار (ثانية)')} value={v.offer} onChange={set('offer')} keyboardType="number-pad" max={3} />
        <Input label={tr('متأخر لو محدش قبله بعد (دقيقة)')} value={v.accept} onChange={set('accept')} keyboardType="number-pad" max={3} />
        <Input label={tr('متأخر لو ما استلمش بعد (دقيقة)')} value={v.pickup} onChange={set('pickup')} keyboardType="number-pad" max={3} />
        <Input label={tr('متأخر لو ما وصلش بعد (دقيقة)')} value={v.delivery} onChange={set('delivery')} keyboardType="number-pad" max={3} />
        {form.result ? <Note tone={form.result.tone}>{form.result.text}</Note> : null}
        <Btn title={tr('احفظ اللي بيحصل لوحده')} busy={form.busy} onPress={submit} />
      </View>
    </Section>
  );
}

function AutoLogoutSettings({ saved, onSaved }: { saved: AutoLogout; onSaved: () => void }) {
  const [on, setOn] = useState({ shop: saved.shop, courier: saved.courier, admin: saved.admin });
  const [v, setV] = useState({ idle: String(saved.idleMin), from: String(saved.from), to: String(saved.to) });
  const set = (k: keyof typeof v) => (x: string) => setV((old) => ({ ...old, [k]: x }));
  const flip = (k: keyof typeof on) => (x: boolean) => setOn((old) => ({ ...old, [k]: x }));
  const form = useSave(onSaved);

  function submit() {
    const p = { ...on, idleMin: Math.round(num(v.idle)), from: num(v.from), to: num(v.to) };
    if (!(p.idleMin >= 5 && p.idleMin <= 720) || ![p.from, p.to].every((h) => Number.isInteger(h) && h >= 0 && h <= 23)) {
      return form.fail(tr('المدة من 5 لـ 720 دقيقة، والساعة من 0 لـ 23.'));
    }
    form.save(() => saveAutoLogout(p));
  }

  return (
    <Section title={tr('الخروج التلقائي')} hint={tr('اللي ما لمسش التطبيق المدة دي، في الساعات دي، بيخرج ويدخل تاني. الطيار في الوردية أو معاه أوردر، والمحل اللي عنده أوردر شغال، ما بيخرجوش.')}>
      <View style={{ padding: space[4], gap: space[3] }}>
        <SwitchRow title={tr('تطبيق المحل')} value={on.shop} onChange={flip('shop')} />
        <SwitchRow title={tr('تطبيق الطيار')} value={on.courier} onChange={flip('courier')} />
        <SwitchRow title={tr('الإدارة (التطبيق واللوحة)')} value={on.admin} onChange={flip('admin')} />
        <Input label={tr('مدة من غير استخدام (دقيقة)')} value={v.idle} onChange={set('idle')} keyboardType="number-pad" max={3} />
        <Input label={tr('من الساعة (0 لـ 23)')} value={v.from} onChange={set('from')} keyboardType="number-pad" max={2} />
        <Input label={tr('لحد الساعة (0 لـ 23)')} hint={tr('0 يعني 12 بالليل. لو الساعتين زي بعض، بيشتغل طول اليوم.')} value={v.to} onChange={set('to')} keyboardType="number-pad" max={2} />
        {form.result ? <Note tone={form.result.tone}>{form.result.text}</Note> : null}
        <Btn testID="save-auto-logout" title={tr('احفظ الخروج التلقائي')} busy={form.busy} onPress={submit} />
      </View>
    </Section>
  );
}

/** The Gmail address new admins are mailed from, for the super admin. The password never comes back. */
function Mail({ saved, onSaved }: { saved: NonNullable<SettingsData['mail']>; onSaved: () => void }) {
  const [name, setName] = useState(saved.name || tr('مشاوير'));
  const [email, setEmail] = useState(saved.email);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState('');
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  async function act(what: string, run: () => Promise<{ ok: boolean; text: string } | null>) {
    setBusy(what);
    setResult(null);
    const answer = await run();
    setBusy('');
    setResult(answer);
  }
  const save = () =>
    act('save', async () => {
      const error = await saveMail({ name, email: email.trim(), password });
      if (error) return { ok: false, text: error };
      setPassword('');
      onSaved();
      return { ok: true, text: tr('اتحفظ. ابعت ميل تجربة تتأكد إنه شغال.') };
    });
  const remove = () =>
    act('remove', async () => {
      const error = await clearMail();
      if (error) return { ok: false, text: error };
      onSaved();
      return null;
    });

  return (
    <Section title={tr('ميل الإرسال')} hint={tr('الأدمن الجديد بيوصله إيميله وكلمة سره المؤقتة من العنوان ده. محتاج حساب Gmail عليه التحقق بخطوتين، وتعمل منه App Password من حساب جوجل ← الأمان.')}>
      <View style={{ padding: space[4], gap: space[3] }}>
        <Input label={tr('اسم المرسل')} value={name} onChange={setName} max={60} />
        <Input label={tr('إيميل Gmail')} value={email} onChange={setEmail} keyboardType="email-address" max={120} />
        <Input label={tr('App Password (16 حرف)')} hint={saved.email ? tr('سيبها فاضية عشان تفضل زي ما هي.') : undefined} value={password} onChange={setPassword} secure max={32} />
        {result ? <Note tone={result.ok ? 'ok' : 'bad'}>{result.text}</Note> : null}
        <Btn title={tr('احفظ ميل الإرسال')} busy={busy === 'save'} onPress={save} />
        {saved.email ? (
          <>
            <Btn variant="quiet" title={tr('ابعت ميل تجربة')} busy={busy === 'test'} onPress={() => act('test', testMail)} />
            <Btn variant="quiet" title={tr('شيل ميل الإرسال')} busy={busy === 'remove'} onPress={remove} />
          </>
        ) : null}
      </View>
    </Section>
  );
}
