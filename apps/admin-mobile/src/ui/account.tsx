import { colors, font, fontSize, space, ZonePicker } from '@mashaweer/mobile';
import { isLoginEmail, loginEmailHintAr, loginEmailNotSavedAr, toLocalEgyptPhone } from '@mashaweer/shared';
import { useEffect, useState, type ComponentProps } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';
import { addAccount, eraseAccount, loginEmail, saveAccount, setLoginEmail } from '../lib/data';
import { Btn, Input, Muted, Note, Sheet } from './kit';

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
  // The email on file; null until it is read, and then the field stays away so that saving cannot take it off.
  const [emailBefore, setEmailBefore] = useState<string | null>(start ? null : '');
  const [email, setEmail] = useState('');
  // The account was added but its email was not: saving again would only say the number is taken.
  const [added, setAdded] = useState(false);

  useEffect(() => {
    if (!start?.phone) return;
    let open = true;
    loginEmail(start.phone).then((v) => {
      if (!open || v === null) return;
      setEmailBefore(v);
      setEmail(v);
    });
    return () => {
      open = false;
    };
  }, [start?.phone]);

  async function save() {
    const mail = email.trim();
    if (mail && !isLoginEmail(mail)) return setError('اكتب الإيميل صح.');
    setBusy(true);
    setError('');
    const err = start ? await saveAccount(role, start.id, a) : await addAccount(role, a, approved);
    if (err) {
      setBusy(false);
      return setError(err);
    }
    const mailErr = mail || emailBefore ? await setLoginEmail(a.phone, mail, !start) : null;
    setBusy(false);
    onDone();
    if (mailErr) {
      if (!start) setAdded(true);
      return setError(start ? loginEmailNotSavedAr.edit : loginEmailNotSavedAr.add);
    }
    onClose();
  }

  return (
    <Sheet open onClose={onClose} title={start ? `تعديل ${start.name || 'الحساب'}` : courier ? 'طيار جديد' : 'محل جديد'}>
      <Input label={courier ? 'اسم الطيار' : 'اسم المحل'} value={a.name} onChange={set('name')} />
      <Input
        label={courier ? 'رقم الموبايل' : 'موبايل صاحب المحل'}
        hint={start ? 'بيدخل بالرقم ده. لو غيّرته هيخرج من التطبيق ويدخل بالجديد.' : 'هيدخل التطبيق بالرقم ده.'}
        value={a.phone}
        onChange={set('phone')}
        keyboardType="phone-pad"
        max={16}
      />
      {emailBefore !== null ? (
        <Input label="الإيميل (اختياري)" hint={start ? loginEmailHintAr.edit : loginEmailHintAr.add} value={email} onChange={setEmail} keyboardType="email-address" max={254} />
      ) : null}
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
      {added ? (
        <Btn grow variant="quiet" title="تمام" onPress={onClose} />
      ) : (
        <Btn grow icon="checkmark" title={start ? 'احفظ' : courier ? 'ضيف الطيار' : 'ضيف المحل'} busy={busy} onPress={save} />
      )}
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
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  switchTitle: { fontFamily: font.semibold, fontSize: fontSize.md, color: colors.ink },
  lines: { fontFamily: font.regular, fontSize: fontSize.md, lineHeight: 26, color: colors.ink },
});
