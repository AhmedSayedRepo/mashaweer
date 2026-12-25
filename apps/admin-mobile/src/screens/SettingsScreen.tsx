import { colors, formatDate, LookChoice, QrCode, radius, space, useAutoRefresh, useRelayPairing, glass } from '@mashaweer/mobile';
import { cairoToday, minutesAgoAr, toWesternDigits } from '@mashaweer/shared';
import { useState } from 'react';
import { Linking, View } from 'react-native';
import { amountOf, makeAdminRelayTicket, removeAdminRelay, saveCourierPayTo } from '../lib/fees';
import { clearMail, deleteZone, saveAutomations, saveDeliverySla, saveMail, saveSettings, testMail, type SettingsData, type Zone } from '../lib/data';
import { DeleteSheet } from '../ui/account';
import { AppHeader, Badge, Btn, Input, LoadError, Muted, Note, Page, Row, Section, Spinner, SwitchRow } from '../ui/kit';

const APP_NAME: Record<string, string> = { shop: 'تطبيق المحل', courier: 'تطبيق الطيار', 'admin-mobile': 'تطبيق الأدمن' };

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
      <AppHeader title="الإعدادات" meta="توزيع الأوردرات، اللي بيحصل لوحده، والمناطق" />
      <Page refreshing={refreshing} onRefresh={onRefresh}>
        <LoadError show={!!error} />
        {!data ? (
          error ? null : <Spinner />
        ) : (
          <>
            {/* Keyed by the saved values: a reload keeps what is being typed until the saved values change. */}
            <Dispatch key={JSON.stringify(data.settings)} saved={data.settings} onSaved={onChanged} />
            <DeliverySla key={data.sla} saved={data.sla} onSaved={onChanged} />
            <Automations key={JSON.stringify(data.automations)} saved={data.automations} onSaved={onChanged} />
            {data.transfer ? <FeeTransferSettings key={`${data.transfer.fee}|${data.transfer.number}|${data.transfer.link}`} saved={data.transfer} onSaved={onChanged} /> : null}
            {data.transfer ? <AdminRelay link={data.transfer.relay} onChanged={onChanged} /> : null}
            {data.mail ? <Mail key={JSON.stringify(data.mail)} saved={data.mail} onSaved={onChanged} /> : null}
            <Section title="المناطق" count={data.zones.length}>
              {data.zones.map((z) => (
                <Row
                  key={z.id}
                  title={z.name}
                  badge={<Badge tone={z.is_active ? 'ok' : 'none'}>{z.is_active ? 'مفتوحة للتسجيل' : 'مقفولة للتسجيل'}</Badge>}
                  lines={[`${z.shops} محل، ${z.couriers} طيار`, !z.boundary && 'من غير حدود', z.shops_outside > 0 && `${z.shops_outside} محل برا الحدود`]}
                  onPress={() => onOpenZone(z.id)}
                  actions={z.shops + z.couriers === 0 ? <Btn small variant="danger" icon="trash-outline" title="امسح المنطقة" onPress={() => setRemoving(z)} /> : null}
                />
              ))}
              <View style={{ padding: space[4] }}>
                <Btn icon="add" title="ضيف منطقة" onPress={() => onOpenZone('new')} />
              </View>
            </Section>
            <Section title="التطبيقات" hint="آخر نسخة لأندرويد. بتتغير لوحدها مع كل نسخة جديدة. تطبيق الأدمن بيظهر هنا بس، مش في صفحة الموقع.">
              {data.apps.length === 0 ? (
                <View style={{ padding: space[4] }}>
                  <Muted>مفيش نسخ متسجّلة لسه. أول نسخة جديدة هتظهر هنا.</Muted>
                </View>
              ) : null}
              {data.apps.map((a) => (
                <Row
                  key={a.app}
                  title={APP_NAME[a.app] ?? a.app}
                  lines={[`نسخة ${a.version} (${a.build})`, `نزلت ${formatDate(cairoToday(new Date(a.created_at)))}`]}
                  actions={<Btn small variant="quiet" icon="download-outline" title="نزّل" onPress={() => void Linking.openURL(a.url).catch(() => {})} />}
                />
              ))}
            </Section>
          </>
        )}
        <LookChoice />
      </Page>
      {removing ? (
        <DeleteSheet
          title={`امسح ${removing.name}؟`}
          lines="المنطقة هتتمسح. المسح مبيرجعش."
          run={() => deleteZone(removing.id)}
          onClose={() => setRemoving(null)}
          onDone={onChanged}
        />
      ) : null}
    </View>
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
    setResult(error ? { tone: 'bad', text: error } : { tone: 'ok', text: 'اتحفظ، واشتغل من دلوقتي.' });
    if (!error) onSaved();
  }
  return { busy, result, save, fail: (text: string) => setResult({ tone: 'bad', text }) };
}

function Dispatch({ saved, onSaved }: { saved: SettingsData['settings']; onSaved: () => void }) {
  const [radius, setRadius] = useState(String(saved.radius / 1000));
  const [wait, setWait] = useState(String(saved.wait / 60));
  const [wide, setWide] = useState(String(saved.wide / 1000));
  const [code, setCode] = useState(saved.code);
  const form = useSave(onSaved);

  function submit() {
    const p = { radiusKm: num(radius), waitMin: num(wait), wideKm: num(wide), code };
    if ([p.radiusKm, p.waitMin, p.wideKm].some((n) => !(n >= 0.5))) return form.fail('كمّل الأرقام. أقل حاجة نص.');
    form.save(() => saveSettings(p));
  }

  return (
    <Section title="توزيع الأوردرات" hint="الأوردر بيروح الأول للطيارين القريبين من المحل. لو محدش قبله في المدة اللي هنا، بيوصل للأبعد. طيار من غير GPS شغال بيشوف كل أوردرات منطقته.">
      <View style={{ padding: space[4], gap: space[3] }}>
        <Input label="الدايرة الأولى (كم)" value={radius} onChange={setRadius} keyboardType="decimal-pad" max={5} />
        <Input label="لو محدش قبل بعد (دقيقة)" value={wait} onChange={setWait} keyboardType="decimal-pad" max={5} />
        <Input label="تكبر لـ (كم)" value={wide} onChange={setWide} keyboardType="decimal-pad" max={5} />
        <SwitchRow
          title="كود التسليم"
          hint="الطيار ميقدرش يسجّل إن الأوردر اتسلّم غير بكود من 4 أرقام مع العميل. العميل بيشوفه في لينك المتابعة، والمحل بيشوفه في الأوردر."
          value={code}
          onChange={setCode}
        />
        {form.result ? <Note tone={form.result.tone}>{form.result.text}</Note> : null}
        <Btn title="احفظ التوزيع" busy={form.busy} onPress={submit} />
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
    <Section title="دفع الوردية بالتحويل" hint="من غير رقم، الطيار بيدفع للإدارة زي الأول. رسايل البنك بتاعة الحساب لازم توصل لموبايل Relay.">
      <View style={{ padding: space[4], gap: space[3] }}>
        <Input label="رسوم اليوم (جنيه)" value={fee} onChange={setFee} keyboardType="decimal-pad" max={7} />
        <Input label="الرقم اللي الطيار يحوّل عليه" value={number} onChange={setNumber} max={60} />
        <Input label="لينك الدفع من إنستا باي (لو عندك)" value={link} onChange={setLink} max={300} placeholder="https://" />
        {form.result ? <Note tone={form.result.tone}>{form.result.text}</Note> : null}
        <Btn testID="save-fee-settings" title="احفظ الدفع" busy={form.busy} onPress={() => form.save(() => saveCourierPayTo(amountOf(fee), number, link))} />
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
    <Section title="تأكيد التحويلات لوحدها" hint="رسوم الطيارين واشتراكات المحلات بتوصلك إنت. اربط Relay بتاعك عشان يطابق كل تحويل برسالة البنك.">
      <View style={{ padding: space[4], gap: space[3] }}>
        <Muted>مين بيربط: إنت للرسوم والاشتراكات. صاحب المحل، لو عايز، لتحويلات عملائه من تطبيق المحل. الطيار ما بيربطش حاجة.</Muted>
        {link ? (
          <Note tone={link.seen_at ? 'ok' : 'warn'}>
            {link.seen_at ? `Relay مربوط · آخر مراجعة ${minutesAgoAr(link.seen_at)}` : 'مستنيين أول مراجعة من Relay.'}
          </Note>
        ) : (
          <Note tone="warn">لسه مش مربوط: إنت بتأكد بإيدك.</Note>
        )}
        {error || pairing.error ? <Note tone="bad">{error || pairing.error}</Note> : null}
        {link?.seen_at ? null : pairing.qr ? (
          <>
            <Muted>افتح كاميرا الموبايل اللي داخل عليه Relay، ووجّهها على الكود.</Muted>
            <QrCode value={pairing.qr} label="كود QR لربط Relay" />
            <Muted>مرة واحدة، ولمدة 10 دقايق. هتظهر هناك صفحة «تربط مشاوير بحسابك؟».</Muted>
            <Btn testID="relay-hide-qr" variant="quiet" title="اخفي الكود" onPress={pairing.hide} />
          </>
        ) : (
          <>
            <Btn testID="relay-open" icon="link-outline" title="اربط Relay" busy={pairing.busy} onPress={() => void pairing.open()} />
            <Btn testID="relay-show-qr" variant="quiet" icon="qr-code-outline" title="Relay على جهاز تاني؟ اعرض QR" disabled={pairing.busy} onPress={() => void pairing.show()} />
          </>
        )}
        {link ? <Btn testID="relay-remove" variant="danger" title="افصل Relay" disabled={removing} onPress={() => void unlink()} /> : null}
      </View>
    </Section>
  );
}

function DeliverySla({ saved, onSaved }: { saved: number; onSaved: () => void }) {
  const [minutes, setMinutes] = useState(String(saved));
  const form = useSave(onSaved);

  function submit() {
    const n = num(minutes);
    if (!(n > 0)) return form.fail('كمّل الأرقام.');
    form.save(() => saveDeliverySla(Math.round(n)));
  }

  return (
    <Section title="المهلة العادية لكل المحلات" hint="من وقت ما المحل يطلب طيار لحد ما العميل يستلم. أي محل من غير مهلة خاصة بيمشي عليها.">
      <View style={{ padding: space[4], gap: space[3] }}>
        <Input label="المهلة (دقيقة)" value={minutes} onChange={setMinutes} keyboardType="number-pad" max={3} />
        {form.result ? <Note tone={form.result.tone}>{form.result.text}</Note> : null}
        <Btn title="احفظ المهلة" busy={form.busy} onPress={submit} />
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
    if ([p.offer, p.accept, p.pickup, p.delivery].some((n) => !(n > 0))) return form.fail('كمّل الأرقام.');
    form.save(() => saveAutomations(p));
  }

  return (
    <Section title="بيحصل لوحده" hint="الأوردر المتأخر بيوصل بيه إشعار للمحل وللأدمن. وصاحب المحل بيوصله تذكير قبل ما اشتراكه يخلص بـ 5 أيام، وفي آخر يوم.">
      <View style={{ padding: space[4], gap: space[3] }}>
        <SwitchRow
          title="الأوردر لأقرب طيار فاضي"
          hint="بيتعرض على أقرب طيار لوحده، ولو ما قبلش بيروح للي بعده، لحد 3 طيارين، وبعدهم لكل القريبين. لو مقفول، بيوصل لكل القريبين من الأول."
          value={auto}
          onChange={setAuto}
        />
        <SwitchRow title="ملخص اليوم للمحلات" hint="إشعار لصاحب المحل الساعة 11 بالليل: اتسلّم كام، واتلغى كام، وفلوس التوصيل والطلبات." value={summary} onChange={setSummary} />
        <Input label="وقت كل طيار (ثانية)" value={v.offer} onChange={set('offer')} keyboardType="number-pad" max={3} />
        <Input label="متأخر لو محدش قبله بعد (دقيقة)" value={v.accept} onChange={set('accept')} keyboardType="number-pad" max={3} />
        <Input label="متأخر لو ما استلمش بعد (دقيقة)" value={v.pickup} onChange={set('pickup')} keyboardType="number-pad" max={3} />
        <Input label="متأخر لو ما وصلش بعد (دقيقة)" value={v.delivery} onChange={set('delivery')} keyboardType="number-pad" max={3} />
        {form.result ? <Note tone={form.result.tone}>{form.result.text}</Note> : null}
        <Btn title="احفظ اللي بيحصل لوحده" busy={form.busy} onPress={submit} />
      </View>
    </Section>
  );
}

/** The Gmail address new admins are mailed from, for the super admin. The password never comes back. */
function Mail({ saved, onSaved }: { saved: NonNullable<SettingsData['mail']>; onSaved: () => void }) {
  const [name, setName] = useState(saved.name || 'مشاوير');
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
      return { ok: true, text: 'اتحفظ. ابعت ميل تجربة تتأكد إنه شغال.' };
    });
  const remove = () =>
    act('remove', async () => {
      const error = await clearMail();
      if (error) return { ok: false, text: error };
      onSaved();
      return null;
    });

  return (
    <Section title="ميل الإرسال" hint="الأدمن الجديد بيوصله إيميله وكلمة سره المؤقتة من العنوان ده. محتاج حساب Gmail عليه التحقق بخطوتين، وتعمل منه App Password من حساب جوجل ← الأمان.">
      <View style={{ padding: space[4], gap: space[3] }}>
        <Input label="اسم المرسل" value={name} onChange={setName} max={60} />
        <Input label="إيميل Gmail" value={email} onChange={setEmail} keyboardType="email-address" max={120} />
        <Input label="App Password (16 حرف)" hint={saved.email ? 'سيبها فاضية عشان تفضل زي ما هي.' : undefined} value={password} onChange={setPassword} secure max={32} />
        {result ? <Note tone={result.ok ? 'ok' : 'bad'}>{result.text}</Note> : null}
        <Btn title="احفظ ميل الإرسال" busy={busy === 'save'} onPress={save} />
        {saved.email ? (
          <>
            <Btn variant="quiet" title="ابعت ميل تجربة" busy={busy === 'test'} onPress={() => act('test', testMail)} />
            <Btn variant="quiet" title="شيل ميل الإرسال" busy={busy === 'remove'} onPress={remove} />
          </>
        ) : null}
      </View>
    </Section>
  );
}
