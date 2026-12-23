import { colors, font, fontSize, radius, space, ZonePicker } from '@mashaweer/mobile';
import { toLocalEgyptPhone } from '@mashaweer/shared';
import { useState, type ComponentProps } from 'react';
import { StyleSheet, Switch, Text, TextInput, View, type KeyboardTypeOptions } from 'react-native';
import { addAccount, eraseAccount, saveAccount } from '../lib/data';
import { Btn, Label, Muted, Note, Sheet } from './kit';

function Input({ label, hint, value, onChange, keyboardType, max = 80 }: { label: string; hint?: string; value: string; onChange: (v: string) => void; keyboardType?: KeyboardTypeOptions; max?: number }) {
  return (
    <View style={{ gap: space[1] }}>
      <Label>{label}</Label>
      <TextInput accessibilityLabel={label} style={s.input} value={value} onChangeText={onChange} keyboardType={keyboardType} maxLength={max} />
      {hint ? <Muted>{hint}</Muted> : null}
    </View>
  );
}

export type AccountStart = { id: string; name: string; phone: string; zone: string | null; plate?: string; category?: string; address?: string };

/** What someone wrote on the landing page. */
export type AccountRequest = { name: string; phone: string; area: string };

/** Adds a shop or a courier, or edits the one in `start`. Mount it only while it is open, so it starts fresh. */
export function AccountSheet({ role, start, request, onClose, onDone }: { role: 'shop' | 'courier'; start?: AccountStart; request?: AccountRequest; onClose: () => void; onDone: () => void }) {
  const courier = role === 'courier';
  const [a, setA] = useState({
    name: start?.name ?? request?.name ?? '',
    phone: toLocalEgyptPhone(start?.phone ?? request?.phone ?? ''),
    zone: start?.zone ?? null,
    plate: start?.plate ?? '',
    category: start?.category ?? '',
    address: start?.address ?? '',
  });
  const [approved, setApproved] = useState(!(request && courier));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (k: keyof typeof a) => (v: string) => setA((x) => ({ ...x, [k]: v }));

  async function save() {
    setBusy(true);
    setError('');
    const err = start ? await saveAccount(role, start.id, a) : await addAccount(role, a, approved);
    setBusy(false);
    if (err) return setError(err);
    onDone();
    onClose();
  }

  return (
    <Sheet open onClose={onClose} title={start ? `تعديل ${start.name || 'الحساب'}` : courier ? 'طيار جديد' : 'محل جديد'}>
      <Input label={courier ? 'اسم الطيار' : 'اسم المحل'} value={a.name} onChange={set('name')} />
      <Input
        label={courier ? 'رقم الموبايل' : 'موبايل صاحب المحل'}
        hint={start ? 'بيدخل بالرقم ده. لو غيّرته هيخرج من التطبيق ويدخل بالجديد.' : 'هيدخل التطبيق بالرقم ده، والكود هيوصله عليه.'}
        value={a.phone}
        onChange={set('phone')}
        keyboardType="phone-pad"
        max={16}
      />
      {courier ? <Input label="رقم لوحة الموتوسيكل" value={a.plate} onChange={set('plate')} max={20} /> : <Input label="نوع المحل" value={a.category} onChange={set('category')} max={40} />}
      {!courier && start ? <Input label="العنوان" value={a.address} onChange={set('address')} max={300} /> : null}
      {request?.area ? <Muted>{`كتب في الطلب إن منطقته: ${request.area}`}</Muted> : null}
      <ZonePicker value={a.zone} onChange={(zone) => setA((x) => ({ ...x, zone }))} />
      {!start ? (
        <View style={s.switchRow}>
          <View style={{ flex: 1 }}>
            <Text style={s.switchTitle}>{courier ? 'وافق عليه من دلوقتي' : 'فعّله من دلوقتي'}</Text>
            <Muted>{courier ? 'اقفلها لو عايزه يرفع صور الورق الأول.' : 'اقفلها لو عايز تراجعه بعد ما يسجّل.'}</Muted>
          </View>
          <Switch accessibilityLabel={courier ? 'وافق عليه من دلوقتي' : 'فعّله من دلوقتي'} value={approved} onValueChange={setApproved} trackColor={{ true: colors.sign, false: colors.lineStrong }} thumbColor="#fff" />
        </View>
      ) : null}
      {error ? <Note tone="bad">{error}</Note> : null}
      <Btn grow icon="checkmark" title={start ? 'احفظ' : courier ? 'ضيف الطيار' : 'ضيف المحل'} busy={busy} onPress={save} />
    </Sheet>
  );
}

/** Asks before something is deleted for good. `run` returns why it could not be, or null. */
export function DeleteSheet({ title, lines, yes = 'أيوه، امسح', icon = 'trash-outline', run, onClose, onDone }: { title: string; lines: string; yes?: string; icon?: ComponentProps<typeof Btn>['icon']; run: () => Promise<string | null>; onClose: () => void; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <Sheet open onClose={onClose} title={title}>
      <Text style={s.lines}>{lines}</Text>
      {error ? <Note tone="bad">{error}</Note> : null}
      <Btn
        grow
        variant="danger"
        icon={icon}
        title={yes}
        busy={busy}
        onPress={async () => {
          setBusy(true);
          const err = await run();
          setBusy(false);
          if (err) return setError(err);
          onClose();
          onDone();
        }}
      />
      <Btn grow variant="quiet" title="لأ" onPress={onClose} />
    </Sheet>
  );
}

export const eraseProps = (userId: string, name: string) => ({
  title: `امسح ${name} نهائيًا؟`,
  lines: 'هيتمسح الاسم والرقم والصور والعملاء، ومش هيقدر يدخل تاني. الأوردرات والمدفوعات بتفضل أرقام في التقارير. المسح مبيرجعش.',
  run: () => eraseAccount(userId),
});

const s = StyleSheet.create({
  input: { minHeight: 48, borderWidth: 1, borderColor: colors.lineStrong, borderRadius: radius.md, paddingHorizontal: space[3], backgroundColor: colors.surface, color: colors.ink, fontFamily: font.regular, fontSize: fontSize.lg, textAlign: 'right' },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  switchTitle: { fontFamily: font.semibold, fontSize: fontSize.md, color: colors.ink },
  lines: { fontFamily: font.regular, fontSize: fontSize.md, lineHeight: 26, color: colors.ink },
});
