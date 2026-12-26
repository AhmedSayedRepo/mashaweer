import { colors, font, fontSize, space, glass } from '@mashaweer/mobile';
import { describeAction, latinDigits, tr } from '@mashaweer/shared';
import { useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { changePassword, confirmFactor, removeFactor, startFactor, type NewFactor, type Security } from '../lib/data';
import { formatLogTime } from '../lib/logFormat';
import { DeleteSheet } from '../ui/account';
import { BiometricSetting } from '../ui/BiometricSetting';
import { QrCode } from '../ui/QrCode';
import { AppHeader, Btn, Empty, Input, kit, LoadError, Muted, Note, Page, Row, Section, Sheet, Spinner } from '../ui/kit';

/** The admin's own sign-in, and what every admin did. */
export function SecurityScreen({ data, error, refreshing, onRefresh, onChanged }: { data: Security | null; error?: boolean; refreshing?: boolean; onRefresh?: () => void; onChanged: () => void }) {
  const [removing, setRemoving] = useState<string | null>(null);
  const [password, setPassword] = useState(false);
  const [done, setDone] = useState('');
  const factors = data?.factors ?? [];
  return (
    <View style={{ flex: 1, ...glass.page }}>
      <AppHeader title={tr('الأمان')} meta={tr('دخولك، وسجل كل حاجة الأدمن عملها')} />
      <Page refreshing={refreshing} onRefresh={onRefresh}>
        <LoadError show={!!error} />
        {done ? <Note tone="ok">{done}</Note> : null}
        {!data ? (
          error ? null : <Spinner />
        ) : (
          <>
            <Section title={tr('الدخول بخطوتين')}>
              <View style={s.body}>
                <Muted>
                  {factors.length
                    ? tr('شغّال: الدخول من الموقع ومن تطبيق الأدمن محتاج كلمة السر وكود من موبايلك. ضيف موبايل تاني احتياطي، عشان لو الأول ضاع تعرف تدخل.')
                    : tr('مش شغّال: أي حد يعرف كلمة السر يقدر يدخل. لما تشغّله، الدخول هيحتاج كمان كود من موبايلك.')}
                </Muted>
                {factors.map((f, i) => (
                  <View key={f.id} style={s.factor}>
                    <View style={{ flex: 1 }}>
                      <Text style={s.factorName}>{tr('موبايل {0}', i + 1)}</Text>
                      <Muted>{tr('اتضاف {0}', formatLogTime(f.created_at))}</Muted>
                    </View>
                    <Btn small variant="quiet" title={tr('شيله')} onPress={() => setRemoving(f.id)} />
                  </View>
                ))}
                <AddFactor
                  key={factors.length}
                  first={factors.length === 0}
                  onDone={() => {
                    setDone(tr('اشتغل. من دلوقتي الدخول محتاج الكود.'));
                    onChanged();
                  }}
                />
              </View>
            </Section>
            <BiometricSetting />
            <Section title={tr('كلمة السر')}>
              <View style={s.body}>
                <Btn variant="quiet" icon="key-outline" title={tr('غيّر كلمة السر')} onPress={() => setPassword(true)} />
              </View>
            </Section>
            <Section title={tr('سجل الإدارة')} count={data.actions.length}>
              {data.actions.length === 0 ? <Empty icon="list-outline" title={tr('لسه مفيش حاجة')}>{tr('أي موافقة أو إيقاف أو تسجيل فلوس هيظهر هنا، ومحدش يقدر يمسحه.')}</Empty> : null}
              {data.actions.map((a) => (
                <Row key={a.id} title={describeAction(a.action, a.details)} lines={[a.target_name, tr('{0}، {1}', a.actor, formatLogTime(a.at))]} />
              ))}
            </Section>
          </>
        )}
      </Page>
      {removing ? (
        <DeleteSheet
          title={tr('تشيل الموبايل ده؟')}
          lines={factors.length === 1 ? tr('الدخول هيبقى بكلمة السر بس.') : tr('مش هتعرف تدخل بالكود بتاعه تاني.')}
          yes={tr('أيوه، شيله')}
          run={() => removeFactor(removing)}
          onClose={() => setRemoving(null)}
          onDone={() => {
            setDone(tr('اتشال.'));
            onChanged();
          }}
        />
      ) : null}
      {password ? <PasswordSheet onClose={() => setPassword(false)} onDone={() => setDone(tr('كلمة السر اتغيرت، والأجهزة التانية هتطلب الدخول من جديد.'))} /> : null}
    </View>
  );
}

function AddFactor({ first, onDone }: { first: boolean; onDone: () => void }) {
  const [factor, setFactor] = useState<NewFactor | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function start() {
    setBusy(true);
    setError('');
    const f = await startFactor();
    setBusy(false);
    if (!f) return setError(tr('ما قدرناش نبدأ. جرّب تاني.'));
    setFactor(f);
  }

  async function confirm() {
    setBusy(true);
    setError('');
    // Not `factor!.id`: the React compiler reads it while drawing, before there is a factor.
    const err = await confirmFactor(factor?.id ?? '', latinDigits(code));
    setBusy(false);
    if (err) return setError(err);
    setFactor(null);
    onDone();
  }

  if (!factor) {
    return (
      <>
        <Btn icon="shield-checkmark-outline" title={first ? tr('شغّل الدخول بخطوتين') : tr('ضيف موبايل تاني')} busy={busy} onPress={start} />
        {error ? <Note tone="bad">{error}</Note> : null}
      </>
    );
  }
  return (
    <View style={{ gap: space[3] }}>
      <Muted>{tr('1. نزّل Google Authenticator. لو التطبيق على الموبايل ده، دوس على الزرار. لو على موبايل تاني، صوّر الكود بيه.')}</Muted>
      <Btn
        variant="quiet"
        icon="open-outline"
        title={tr('افتح تطبيق الأكواد')}
        onPress={() => void Linking.openURL(factor.uri).catch(() => setError(tr('مفيش تطبيق أكواد على الموبايل ده. نزّل Google Authenticator.')))}
      />
      <QrCode uri={factor.qr} label={tr('كود QR لتطبيق الأكواد')} />
      <Muted>{tr('أو اكتب المفتاح ده في تطبيق الأكواد:')}</Muted>
      <Text selectable testID="factor-secret" style={s.secret}>
        {factor.secret}
      </Text>
      <Muted>{tr('2. اكتب الـ 6 أرقام اللي ظهرت في تطبيق الأكواد.')}</Muted>
      <Input label={tr('الكود')} value={code} onChange={setCode} keyboardType="number-pad" max={7} onSubmit={confirm} />
      {error ? <Note tone="bad">{error}</Note> : null}
      <View style={kit.inline}>
        <Btn grow title={tr('تأكيد')} busy={busy} onPress={confirm} />
        <Btn variant="quiet" title={tr('إلغاء')} onPress={() => setFactor(null)} />
      </View>
    </View>
  );
}

function PasswordSheet({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function save() {
    setBusy(true);
    setError('');
    const err = await changePassword(password, again);
    setBusy(false);
    if (err) return setError(err);
    onDone();
    onClose();
  }

  return (
    <Sheet open onClose={onClose} title={tr('كلمة سر جديدة')}>
      <Muted>{tr('8 حروف أو أكتر. الأجهزة التانية المفتوحة بالحساب ده هتطلب الدخول من جديد.')}</Muted>
      <Input label={tr('كلمة السر الجديدة')} value={password} onChange={setPassword} secure max={72} />
      <Input label={tr('اكتبها تاني')} value={again} onChange={setAgain} secure max={72} />
      {error ? <Note tone="bad">{error}</Note> : null}
      <Btn grow title={tr('احفظ')} busy={busy} onPress={save} />
    </Sheet>
  );
}

const s = StyleSheet.create({
  body: { padding: space[4], gap: space[3] },
  factor: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  factorName: { fontFamily: font.semibold, fontSize: fontSize.md, color: colors.ink },
  secret: { fontFamily: 'monospace', fontSize: 15, color: colors.ink, textAlign: 'center', writingDirection: 'ltr' },
});
