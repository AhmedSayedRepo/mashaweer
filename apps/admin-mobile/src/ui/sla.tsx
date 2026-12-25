import { SlaBar, slaTint, colors, font, fontSize, radius, shadow, space } from '@mashaweer/mobile';
export { SlaSummary } from '@mashaweer/mobile';
import { ORDER_STATUS_AR, SLA_COLORS, slaMinutes, slaView, toWesternDigits, type Sla } from '@mashaweer/shared';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { saveShopSla, type Order } from '../lib/data';
import { courierName, formatTime } from '../lib/format';
import { Btn, Input, Note, Section, Segmented } from './kit';

/** Where an order stands against its shop's delivery time. */
export function orderSla(o: Order, standard: number, now: number): Sla {
  return slaView(o.requested_at, slaMinutes(o.shops?.sla_minutes, standard), now);
}

/** An order on the way: its colour and bar fill as the shop's time runs out. */
export function SlaOrderRow({ o, sla, now, onPress }: { o: Order; sla: Sla; now: number; onPress: () => void }) {
  const c = SLA_COLORS[sla.state];
  const courier = o.couriers ? courierName(o.couriers) : null;
  return (
    <Pressable
      testID={`sla-${sla.state}`}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [s.card, s.order, slaTint(sla), pressed && { opacity: 0.7 }]}
    >
      <View style={s.line}>
        <Text style={s.name} numberOfLines={1}>
          {o.shops?.name ?? 'محل'}
        </Text>
        <Text style={s.small}>اتطلب {formatTime(o.requested_at)}</Text>
      </View>
      <Text style={s.address} numberOfLines={2}>
        {o.dropoff_address}
      </Text>
      <Text style={s.courier} numberOfLines={1}>
        {o.unserved ? 'مفيش طيار متاح' : [ORDER_STATUS_AR[o.status], courier].filter(Boolean).join(' · ')}
      </Text>
      <View style={s.bar}>
        <SlaBar sla={sla} />
      </View>
      <View style={s.line}>
        <Text style={[s.time, { color: c.ink }]}>{sla.text}</Text>
        <Text style={s.small}>{sla.of}</Text>
      </View>
    </Pressable>
  );
}

/** One shop's delivery time: the standard one, or its own. */
export function ShopSla({ shop, own, standard, onSaved }: { shop: string; own: number | null; standard: number; onSaved: () => void }) {
  const [mode, setMode] = useState<'standard' | 'own'>(own == null ? 'standard' : 'own');
  const [minutes, setMinutes] = useState(String(own ?? standard));
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ tone: 'ok' | 'bad'; text: string } | null>(null);

  async function submit() {
    const n = Number(toWesternDigits(minutes));
    if (mode === 'own' && !(Number.isInteger(n) && n > 0)) return setResult({ tone: 'bad', text: 'اكتب المهلة بالدقايق.' });
    setBusy(true);
    setResult(null);
    const error = await saveShopSla(shop, mode === 'own' ? n : null);
    setBusy(false);
    setResult(error ? { tone: 'bad', text: error } : { tone: 'ok', text: 'اتحفظ، واشتغل من دلوقتي.' });
    if (!error) onSaved();
  }

  return (
    <Section title="مهلة التوصيل" hint="الأوردر يبقى متأخر لو ما اتسلّمش في المهلة دي، من وقت ما المحل طلب طيار.">
      <View style={{ padding: space[4], gap: space[3] }}>
        <Segmented
          value={mode}
          onChange={setMode}
          options={[
            { value: 'standard', label: `العادية (${standard})` },
            { value: 'own', label: 'مهلة للمحل ده' },
          ]}
        />
        {mode === 'own' ? <Input label="المهلة (دقيقة)" value={minutes} onChange={setMinutes} keyboardType="number-pad" max={3} /> : null}
        {result ? <Note tone={result.tone}>{result.text}</Note> : null}
        <Btn title="حفظ المهلة" busy={busy} onPress={() => void submit()} />
      </View>
    </Section>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.lg + 6, borderWidth: 1, borderColor: colors.line, boxShadow: shadow.card },
  order: { padding: space[4], gap: space[1] },
  line: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[2] },
  name: { flex: 1, fontFamily: font.bold, fontSize: fontSize.lg, color: colors.ink },
  address: { fontFamily: font.regular, fontSize: fontSize.md, color: colors.inkSoft },
  courier: { fontFamily: font.semibold, fontSize: fontSize.md, color: colors.sign },
  small: { fontFamily: font.medium, fontSize: fontSize.sm, color: colors.muted },
  bar: { marginTop: space[2] },
  time: { fontFamily: font.bold, fontSize: fontSize.lg },
});
