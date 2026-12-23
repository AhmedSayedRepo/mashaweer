import { errorMessageAr, isValidOtp, normalizeEgyptPhone, toLocalEgyptPhone, toWesternDigits, whatsAppLink, whatsAppLoginMessageAr } from '@mashaweer/shared';
import { useEffect, useState } from 'react';
import { AppState, Linking, StyleSheet, Text, View } from 'react-native';
import { logError, logEvent } from './log';
import { getSupabase } from './supabase';
import { colors, font, fontSize, space } from './theme';
import { Body, Button, ErrorText, Field, Panel, Screen, Title, ZoneSign } from './ui';
import { useHoldUpdate } from './updates';

type Role = 'shop' | 'courier';
type Props = { role: Role };
/** Signing in by sending Mashaweer a message: the ticket stays here, the word goes in the message. */
type WhatsAppLogin = { ticket: string; word: string; send_to: string };

const ROLE = {
  shop: { sub: 'للمحلات', tagline: 'اطلب طيار لأوردراتك من غير مكالمات.' },
  courier: { sub: 'للطيارين', tagline: 'استلم مشاوير المحلات اللي حواليك.' },
} as const;

/** Two steps: phone number -> 6-digit code, by SMS or WhatsApp. New numbers are signed up with the given role. */
export function PhoneLogin({ role }: Props) {
  useHoldUpdate();
  const [step, setStep] = useState<'phone' | 'code'>('phone');
  const [phoneInput, setPhoneInput] = useState('');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [whatsApp, setWhatsApp] = useState<WhatsAppLogin | null>(null);
  const [waiting, setWaiting] = useState(false);

  async function sendCode() {
    const normalized = normalizeEgyptPhone(phoneInput);
    if (!normalized) {
      setError('اكتب رقم موبايل مصري صحيح، زي 01012345678');
      return;
    }
    setBusy(true);
    setError('');
    const { error } = await getSupabase().auth.signInWithOtp({
      phone: normalized,
      options: { data: { role } },
    });
    setBusy(false);
    if (error) {
      setError(
        error.status === 429
          ? 'استنى دقيقة قبل ما تطلب كود جديد.'
          : error.code === 'sms_send_failed' || error.code === 'sms_provider_disabled'
            ? 'مقدرناش نبعت رسالة الكود للرقم ده دلوقتي. التجربة شغالة بأرقام الاختبار بس لحد ما نفعّل خدمة الرسايل.'
            : errorMessageAr(error),
      );
      return;
    }
    setPhone(normalized);
    setStep('code');
    setWaiting(false);
    // Nothing comes back when it is not set up: then the code comes by hand, as before.
    const { data } = await getSupabase().rpc('start_whatsapp_login', { p_phone: normalized });
    setWhatsApp(data?.[0] ?? null);
  }

  function openWhatsApp() {
    if (!whatsApp) return;
    logEvent('info', 'auth.whatsapp_opened');
    setWaiting(true);
    Linking.openURL(whatsAppLink(whatsApp.send_to, whatsAppLoginMessageAr(whatsApp.word))).catch((e) => {
      logError('error.open_whatsapp', e);
      setWaiting(false);
      setError('مقدرناش نفتح واتساب. استنى الكود من الإدارة.');
    });
  }

  // Once the message is on its way, asks whether it arrived, and signs in with the code it opens.
  const ticket = waiting ? whatsApp?.ticket : undefined;
  useEffect(() => {
    if (!ticket) return;
    let done = false;
    let asking = false;
    async function ask() {
      if (done || asking) return;
      asking = true;
      const { data: token } = await getSupabase().rpc('whatsapp_login_code', { p_ticket: ticket! });
      if (token && !done) {
        done = true;
        const { error } = await getSupabase().auth.verifyOtp({ phone, token, type: 'sms' });
        if (error) {
          setWaiting(false);
          setError('الكود انتهى. دوس «غيّر الرقم» واطلب كود جديد.');
        }
      }
      asking = false;
    }
    const timer = setInterval(ask, 3000);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void ask();
    });
    return () => {
      done = true;
      clearInterval(timer);
      sub.remove();
    };
  }, [ticket, phone]);

  async function verify() {
    if (!isValidOtp(code)) {
      setError('الكود 6 أرقام.');
      return;
    }
    setBusy(true);
    setError('');
    const { error } = await getSupabase().auth.verifyOtp({
      phone,
      token: toWesternDigits(code.trim()),
      type: 'sms',
    });
    setBusy(false);
    if (error) setError('الكود غلط أو انتهى. جرّب تاني أو اطلب كود جديد.');
  }

  if (step === 'phone') {
    return (
      <PhoneStep role={role} value={phoneInput} onChange={setPhoneInput} error={error} busy={busy} onSubmit={sendCode} />
    );
  }
  return (
    <CodeStep
      role={role}
      phone={phone}
      value={code}
      onChange={setCode}
      error={error}
      busy={busy}
      onSubmit={verify}
      onWhatsApp={whatsApp ? openWhatsApp : undefined}
      waiting={waiting}
      onChangeNumber={() => {
        setStep('phone');
        setCode('');
        setError('');
        setWhatsApp(null);
        setWaiting(false);
      }}
    />
  );
}

type StepProps = { role: Role; value: string; onChange: (v: string) => void; error: string; busy: boolean; onSubmit: () => void };

export function PhoneStep({ role, value, onChange, error, busy, onSubmit }: StepProps) {
  return (
    <Screen sign={{ title: 'مشاوير', sub: ROLE[role].sub, tagline: ROLE[role].tagline }}>
      <View style={{ gap: space[2] }}>
        <Title>ادخل برقم موبايلك</Title>
        <Body muted>هيوصلك كود من 6 أرقام في رسالة SMS أو واتساب.</Body>
      </View>
      <Panel>
        <Field
          testID="phone-input"
          label="رقم الموبايل"
          placeholder="01012345678"
          keyboardType="phone-pad"
          autoComplete="tel"
          ltr
          value={value}
          onChangeText={onChange}
          maxLength={16}
        />
        <ErrorText>{error}</ErrorText>
        <Button testID="send-code" title="ابعت الكود" onPress={onSubmit} loading={busy} />
      </Panel>
      <View style={styles.zoneLine}>
        <Text style={styles.zoneLabel}>شغّالين دلوقتي في</Text>
        <ZoneSign name="حدائق الأهرام" />
      </View>
    </Screen>
  );
}

export function CodeStep({
  role,
  phone,
  value,
  onChange,
  error,
  busy,
  onSubmit,
  onChangeNumber,
  onWhatsApp,
  waiting,
}: StepProps & { phone: string; onChangeNumber: () => void; onWhatsApp?: () => void; waiting?: boolean }) {
  return (
    <Screen sign={{ title: 'مشاوير', sub: ROLE[role].sub }}>
      <View style={{ gap: space[2] }}>
        <Title>اكتب الكود</Title>
        <Body muted>
          هيوصلك كود من 6 أرقام على <Text style={styles.number}>{`\u2066${toLocalEgyptPhone(phone)}\u2069`}</Text> في رسالة
          SMS أو واتساب. ممكن ياخد كام دقيقة، سيب الشاشة دي مفتوحة.
        </Body>
      </View>
      {onWhatsApp ? (
        <Panel title="ادخل على طول من واتساب">
          <Body muted>
            {waiting ? 'مستنيين رسالتك. ابعتها وارجع هنا، وهتدخل لوحدك.' : 'هيفتحلك رسالة جاهزة لمشاوير. ابعتها من نفس الرقم، وارجع هنا تلاقي نفسك دخلت.'}
          </Body>
          <Button testID="whatsapp-login" icon="whatsapp" title={waiting ? 'افتح واتساب تاني' : 'ادخل بواتساب'} onPress={onWhatsApp} />
        </Panel>
      ) : null}
      <Panel title={onWhatsApp ? 'أو استنى الكود' : undefined}>
        <Field
          testID="code-input"
          label="الكود"
          placeholder="••••••"
          keyboardType="number-pad"
          autoComplete="one-time-code"
          textContentType="oneTimeCode"
          ltr
          style={styles.code}
          value={value}
          onChangeText={onChange}
          maxLength={6}
        />
        <ErrorText>{error}</ErrorText>
        <Button testID="verify-code" variant={onWhatsApp ? 'secondary' : 'primary'} title="دخول" onPress={onSubmit} loading={busy} />
      </Panel>
      <Button variant="quiet" title="غيّر الرقم" onPress={onChangeNumber} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  zoneLine: { flexDirection: 'row', alignItems: 'center', gap: space[2], marginTop: 'auto', paddingTop: space[4] },
  zoneLabel: { fontFamily: font.regular, fontSize: fontSize.md, color: colors.muted },
  number: { fontFamily: font.semibold, color: colors.ink },
  code: { fontFamily: font.heavy, fontSize: 26, letterSpacing: 10, textAlign: 'center' },
});
