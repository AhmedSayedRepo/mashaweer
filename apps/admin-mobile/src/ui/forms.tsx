import Ionicons from '@expo/vector-icons/Ionicons';
import { colors, font, fontSize, formatDate, radius, space } from '@mashaweer/mobile';
import {
  addDays,
  cairoToday,
  formatEgp,
  nextSubscriptionStart,
  subscriptionPlanAr,
  PAYMENT_METHOD_AR,
  toWesternDigits,
  type Enums, tr } from '@mashaweer/shared';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { assignOrder, reassignOrder, recordDayPass, recordSubscription } from '../lib/data';
import { loadDayFee } from '../lib/fees';
import {
  DEFAULT_DAY_PASS_EGP,
  DEFAULT_SUBSCRIPTION_EGP,
  MONTH_DAYS,
  type CourierOption,
} from '../lib/format';
import { Badge, Btn, Label, Muted, Note, Sheet } from './kit';

type Method = Enums<'payment_method'>;
const METHODS: Method[] = ['cash', 'vodafone_cash', 'instapay'];

function MethodPicker({ value, onChange }: { value: Method; onChange: (m: Method) => void }) {
  return (
    <View style={{ gap: space[2] }}>
      <Label>{tr('اتدفع إزاي')}</Label>
      <View style={s.methods} accessibilityRole="radiogroup">
        {METHODS.map((m) => {
          const on = m === value;
          return (
            <Pressable
              key={m}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              onPress={() => onChange(m)}
              style={[s.method, on && s.methodOn]}
            >
              <Text style={[s.methodText, on && { color: colors.onSign }]}>{PAYMENT_METHOD_AR[m]}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function AmountInput({
  value,
  onChange,
  step,
}: {
  value: string;
  onChange: (v: string) => void;
  step: number;
}) {
  const n = Number(toWesternDigits(value)) || 0;
  return (
    <View style={{ gap: space[2] }}>
      <Label>{tr('المبلغ (جنيه)')}</Label>
      <View style={s.stepper}>
        <StepBtn
          icon="remove"
          label={tr('أقل {0}', step)}
          onPress={() => onChange(String(Math.max(0, n - step)))}
        />
        <TextInput
          accessibilityLabel={tr('المبلغ')}
          keyboardType="number-pad"
          value={value}
          onChangeText={onChange}
          style={s.amount}
          maxLength={6}
        />
        <StepBtn icon="add" label={tr('زوّد {0}', step)} onPress={() => onChange(String(n + step))} />
      </View>
    </View>
  );
}

function StepBtn({ icon, label, onPress }: { icon: 'add' | 'remove'; label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [s.stepBtn, pressed && { backgroundColor: colors.signTint }]}
    >
      <Ionicons name={icon} size={22} color={colors.accent} />
    </Pressable>
  );
}

function Result({ error, ok }: { error: string; ok: string }) {
  if (error) return <Note tone="bad">{error}</Note>;
  if (ok) return <Note tone="ok">{ok}</Note>;
  return null;
}

const DURATIONS = [
  { key: 'm1', label: tr('شهر'), days: MONTH_DAYS },
  { key: 'm3', label: tr('3 شهور'), days: MONTH_DAYS * 3 + 2 },
  { key: 'w1', label: tr('أسبوع'), days: 6 },
] as const;

/** Record a shop's subscription: amount, start day, length, how it was paid. */
export function SubscriptionSheet({
  shop,
  endsOn,
  withRelay = false,
  open,
  onClose,
  onDone,
}: {
  shop: { id: string; name: string } | null;
  /** The last day the shop paid for: a renewal starts the day after it. */
  endsOn?: string;
  /** The plan the shop has now: a renewal keeps it. */
  withRelay?: boolean;
  open: boolean;
  onClose: () => void;
  onDone: () => void;
}) {
  const today = cairoToday();
  const [relay, setRelay] = useState(withRelay);
  // With Relay it is more, and the admin types it.
  const [amount, setAmount] = useState(withRelay ? '' : String(DEFAULT_SUBSCRIPTION_EGP));
  const [starts, setStarts] = useState(() => nextSubscriptionStart(endsOn, today));
  const [duration, setDuration] = useState<(typeof DURATIONS)[number]['key']>('m1');
  const [method, setMethod] = useState<Method>('cash');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const days = DURATIONS.find((d) => d.key === duration)!.days;
  const ends = addDays(starts, days);

  async function save() {
    if (!shop) return;
    setBusy(true);
    setError('');
    const err = await recordSubscription({
      shopId: shop.id,
      // Left empty is not free.
      amount: amount.trim() ? Number(toWesternDigits(amount)) : NaN,
      startsOn: starts,
      endsOn: ends,
      method,
      withRelay: relay,
    });
    setBusy(false);
    if (err) return setError(err);
    setOk(tr('اتسجّل الاشتراك.'));
    onDone();
  }

  function choose(on: boolean) {
    setRelay(on);
    // The two have different prices: the usual one is never recorded for the other by mistake.
    if (on && amount === String(DEFAULT_SUBSCRIPTION_EGP)) setAmount('');
    if (!on && !amount) setAmount(String(DEFAULT_SUBSCRIPTION_EGP));
  }

  function close() {
    setError('');
    setOk('');
    onClose();
  }

  return (
    <Sheet open={open} onClose={close} title={tr('اشتراك {0}', shop?.name ?? '')}>
      <View style={{ gap: space[2] }}>
        <Label>{tr('الاشتراك')}</Label>
        <View style={s.methods} accessibilityRole="radiogroup">
          {[false, true].map((on) => (
            <Pressable
              key={String(on)}
              testID={on ? 'plan-relay' : 'plan-alone'}
              accessibilityRole="radio"
              accessibilityState={{ checked: relay === on }}
              onPress={() => choose(on)}
              style={[s.method, relay === on && s.methodOn]}
            >
              <Text style={[s.methodText, relay === on && { color: colors.onSign }]}>{subscriptionPlanAr(on)}</Text>
            </Pressable>
          ))}
        </View>
      </View>
      <AmountInput value={amount} onChange={setAmount} step={50} />
      <View style={{ gap: space[2] }}>
        <Label>{tr('يبدأ من')}</Label>
        <View style={s.stepper}>
          <StepBtn icon="remove" label={tr('يوم قبل')} onPress={() => setStarts(addDays(starts, -1))} />
          <Text style={s.dateText}>
            {starts === today ? tr('النهارده، {0}', formatDate(starts)) : formatDate(starts)}
          </Text>
          <StepBtn icon="add" label={tr('يوم بعد')} onPress={() => setStarts(addDays(starts, 1))} />
        </View>
      </View>
      <View style={{ gap: space[2] }}>
        <Label>{tr('المدة')}</Label>
        <View style={s.methods}>
          {DURATIONS.map((d) => {
            const on = d.key === duration;
            return (
              <Pressable
                key={d.key}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                onPress={() => setDuration(d.key)}
                style={[s.method, on && s.methodOn]}
              >
                <Text style={[s.methodText, on && { color: colors.onSign }]}>{d.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>
      <MethodPicker value={method} onChange={setMethod} />
      <Note>
        {[
          tr('{0}، من {1} لحد {2} ({3} يوم){4}.', subscriptionPlanAr(relay), formatDate(starts), formatDate(ends), days + 1, amount.trim() ? tr('، {0}', formatEgp(Number(toWesternDigits(amount)) || 0)) : ''),
          relay && starts > today ? tr('الربط مع Relay هيشتغل من يوم البداية. لو عايزه دلوقتي، خلي البداية النهارده.') : '',
        ]
          .join(' ')
          .trim()}
      </Note>
      <Result error={error} ok={ok} />
      {ok ? (
        <Btn title={tr('تمام')} variant="quiet" onPress={close} />
      ) : (
        <Btn testID="save-subscription" title={tr('سجّل الاشتراك')} icon="checkmark" busy={busy} onPress={save} />
      )}
    </Sheet>
  );
}

/** Record today's entry fee for a courier. */
export function DayPassSheet({
  courier,
  open,
  onClose,
  onDone,
}: {
  courier: { id: string; name: string } | null;
  open: boolean;
  onClose: () => void;
  onDone: () => void;
}) {
  const [amount, setAmount] = useState(String(DEFAULT_DAY_PASS_EGP));
  // The fee of the settings, unless the admin already typed another.
  useEffect(() => {
    if (open) void loadDayFee().then((fee) => fee && setAmount((old) => (old === String(DEFAULT_DAY_PASS_EGP) ? String(fee) : old)));
  }, [open]);
  const [method, setMethod] = useState<Method>('cash');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');

  async function save() {
    if (!courier) return;
    setBusy(true);
    setError('');
    const err = await recordDayPass({
      courierId: courier.id,
      amount: Number(toWesternDigits(amount)),
      method,
    });
    setBusy(false);
    if (err) return setError(err);
    setOk(tr('اتسجّلت رسوم النهارده.'));
    onDone();
  }

  function close() {
    setError('');
    setOk('');
    onClose();
  }

  return (
    <Sheet open={open} onClose={close} title={tr('رسوم النهارده: {0}', courier?.name ?? '')}>
      <AmountInput value={amount} onChange={setAmount} step={5} />
      <MethodPicker value={method} onChange={setMethod} />
      <Result error={error} ok={ok} />
      {ok ? (
        <Btn title={tr('تمام')} variant="quiet" onPress={close} />
      ) : (
        <Btn testID="save-day-pass" title={tr('سجّل الرسوم')} icon="checkmark" busy={busy} onPress={save} />
      )}
    </Sheet>
  );
}

/** Give a waiting order to a courier the admin picked (after calling them). */
export function AssignSheet({
  order,
  options: all,
  open,
  onClose,
  onDone,
}: {
  /** With `from`, the order moves from that courier to another one. */
  order: { id: string; title: string; from?: string | null } | null;
  options: (CourierOption & { distance?: string })[];
  open: boolean;
  onClose: () => void;
  onDone: () => void;
}) {
  const [picked, setPicked] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const from = order?.from ?? null;
  const options = all.filter((o) => o.id !== from);
  const chosen = picked ?? options[0]?.id ?? null;
  const offShift = options.find((o) => o.id === chosen)?.available === false;

  async function save() {
    if (!order || !chosen) return;
    setBusy(true);
    setError('');
    const err = from ? await reassignOrder(order.id, from, chosen) : await assignOrder(order.id, chosen);
    setBusy(false);
    if (err) return setError(err);
    setOk(from ? tr('الأوردر اتحوّل للطيار الجديد.') : tr('الأوردر اتسجّل على الطيار.'));
    onDone();
  }

  function close() {
    setError('');
    setOk('');
    setPicked(null);
    onClose();
  }

  return (
    <Sheet open={open} onClose={close} title={`${from ? tr('حوّل الأوردر لطيار تاني') : tr('ادي الأوردر لطيار')}: ${order?.title ?? ''}`}>
      {options.length === 0 ? (
        <Muted>{tr('مفيش طيارين متوافق عليهم لسه.')}</Muted>
      ) : (
        <>
          <Muted>{tr('كلّم الطيار الأول واتأكد إنه فاضي، وبعدين اختاره هنا. الأقرب والمتاح فوق.')}</Muted>
          <View style={s.list} accessibilityRole="radiogroup">
            {options.map((c) => {
              const on = c.id === chosen;
              return (
                <Pressable
                  key={c.id}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  onPress={() => setPicked(c.id)}
                  style={[s.option, on && s.optionOn]}
                >
                  <Ionicons
                    name={on ? 'radio-button-on' : 'radio-button-off'}
                    size={22}
                    color={on ? colors.accent : colors.lineStrong}
                  />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={s.optionName}>{c.name}</Text>
                    <View style={s.optionMeta}>
                      <Badge tone={c.available ? 'ok' : 'none'}>{c.available ? tr('متاح') : tr('مش متاح')}</Badge>
                      {!c.paid ? <Badge tone="warn">{tr('ما دفعش النهارده')}</Badge> : null}
                      {c.distance ? <Text style={s.optionHint}>{c.distance}</Text> : null}
                    </View>
                  </View>
                </Pressable>
              );
            })}
          </View>
        </>
      )}
      {offShift && !ok ? <Note tone="warn">{tr('الطيار ده مش فاتح وردية دلوقتي، وممكن ما ياخدش باله من الأوردر. كلّمه قبل ما تديهوله.')}</Note> : null}
      <Result error={error} ok={ok} />
      {ok ? (
        <Btn title={tr('تمام')} variant="quiet" onPress={close} />
      ) : (
        <Btn
          testID="assign-order"
          title={offShift ? tr('اديهوله برضه') : from ? tr('حوّل الأوردر للطيار ده') : tr('سجّل الأوردر على الطيار')}
          icon="bicycle"
          busy={busy}
          disabled={!chosen}
          onPress={save}
        />
      )}
    </Sheet>
  );
}

const s = StyleSheet.create({
  methods: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  method: {
    minHeight: 42,
    paddingHorizontal: space[4],
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  methodOn: { backgroundColor: colors.sign, borderColor: colors.sign },
  methodText: { fontFamily: font.semibold, fontSize: fontSize.md, color: colors.inkSoft },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  stepBtn: {
    width: 48,
    height: 48,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  amount: {
    flex: 1,
    minWidth: 0,
    minHeight: 48,
    borderWidth: 1.5,
    borderColor: colors.lineStrong,
    borderRadius: radius.md,
    fontFamily: font.heavy,
    fontSize: fontSize.xl,
    color: colors.ink,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  dateText: {
    flex: 1,
    fontFamily: font.semibold,
    fontSize: fontSize.lg,
    color: colors.ink,
    textAlign: 'center',
  },
  list: { gap: space[2] },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    padding: space[3],
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
  },
  optionOn: { borderColor: colors.sign, backgroundColor: colors.signTint },
  optionName: { fontFamily: font.semibold, fontSize: fontSize.lg, color: colors.ink },
  optionMeta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space[2] },
  optionHint: { fontFamily: font.regular, fontSize: fontSize.sm, color: colors.muted },
});
