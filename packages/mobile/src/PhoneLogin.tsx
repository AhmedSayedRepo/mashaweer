import { codeFromText, errorMessageAr, isValidOtp, joinUrl, normalizeEgyptPhone, toLocalEgyptPhone, toWesternDigits, whatsAppLink, whatsAppLoginMessageAr, tr } from '@mashaweer/shared';
import { requireOptionalNativeModule } from 'expo';
import { useEffect, useState } from 'react';
import { AppState, Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { logError, logEvent, logged } from './log';
import { getSupabase } from './supabase';
import { CodeBoxes, SignInHero } from './SignInParts';
import { colors, font, fontSize, space } from './theme';
import { Button, ErrorText, Field, Screen, Title, ZoneSign } from './ui';
import { useHoldUpdate } from './updates';
import { AppVersion } from './WhatsNew';

// An app installed before the clipboard was added gets this file in an update but not the module: there
// the paste button is left out. Importing it at the top would stop such an app from opening.
const Clipboard =
  Platform.OS === 'web' || requireOptionalNativeModule('ExpoClipboard') ? (require('expo-clipboard') as typeof import('expo-clipboard')) : null;

type Role = 'shop' | 'courier';
type Props = { role: Role };
/** Signing in by sending Mashaweer a message: the ticket stays here, the word goes in the message. */
type WhatsAppLogin = { ticket: string; word: string; send_to: string };

/** Two steps: phone number -> 6-digit code, by SMS or WhatsApp. A number that isn't registered for this app gets no code. */
export function PhoneLogin({ role }: Props) {
  useHoldUpdate();
  const [step, setStep] = useState<'phone' | 'code'>('phone');
  const [phoneInput, setPhoneInput] = useState('');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [unregistered, setUnregistered] = useState(false);
  const [whatsApp, setWhatsApp] = useState<WhatsAppLogin | null>(null);
  const [waiting, setWaiting] = useState(false);

  async function sendCode() {
    setUnregistered(false);
    const normalized = normalizeEgyptPhone(phoneInput);
    if (!normalized) {
      setError(tr('اكتب رقم موبايل مصري صحيح، زي 01012345678'));
      return;
    }
    setBusy(true);
    setError('');
    // No answer (no network, or a server that was asked too often) changes nothing: the code is asked for as usual.
    const { data: registered } = await getSupabase().rpc('phone_registered_for', { p_app: role, p_phone: normalized });
    if (registered === false) {
      setBusy(false);
      setUnregistered(true);
      // Only that it isn't registered here, never what else the number may be.
      setError(
        role === 'shop'
          ? tr('انت مش متسجل بالرقم ده على تطبيق المحل. علشان تنضم، ابعت طلب انضمام.')
          : tr('انت مش متسجل بالرقم ده على تطبيق الطيار. علشان تنضم، ابعت طلب انضمام.'),
      );
      return;
    }
    const { error } = await getSupabase().auth.signInWithOtp({
      phone: normalized,
      options: { data: { role } },
    });
    setBusy(false);
    if (error) {
      setError(
        error.status === 429
          ? tr('استنى دقيقة قبل ما تطلب كود جديد.')
          : error.code === 'sms_send_failed' || error.code === 'sms_provider_disabled'
            ? tr('مقدرناش نبعت رسالة الكود للرقم ده دلوقتي. جرّب بعد شوية، أو كلّم الإدارة.')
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
      setError(tr('مقدرناش نفتح واتساب. استنى الكود من الإدارة.'));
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
          setError(tr('الكود انتهى. دوس «غيّر الرقم» واطلب كود جديد.'));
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
      setError(tr('الكود 6 أرقام.'));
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
    if (error) setError(tr('الكود غلط أو انتهى. جرّب تاني أو اطلب كود جديد.'));
  }

  if (step === 'phone') {
    return (
      <PhoneStep
        role={role}
        value={phoneInput}
        onChange={setPhoneInput}
        error={error}
        busy={busy}
        onSubmit={sendCode}
        onJoin={unregistered ? () => Linking.openURL(joinUrl(role)).catch(() => setError(tr('مقدرناش نفتح الصفحة.'))) : undefined}
      />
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

export function PhoneStep({ role, value, onChange, error, busy, onSubmit, onJoin }: StepProps & { onJoin?: () => void }) {
  return (
    <Screen width={460} header={<SignInHero role={role} />}>
      <Title>{tr('ادخل برقم موبايلك')}</Title>
      <Field
        testID="phone-input"
        label={tr('رقم الموبايل')}
        placeholder="01012345678"
        keyboardType="phone-pad"
        autoComplete="tel"
        ltr
        style={styles.phone}
        value={value}
        onChangeText={onChange}
        maxLength={16}
      />
      <ErrorText>{error}</ErrorText>
      {onJoin ? <Button testID="join-request" variant="secondary" icon="account-plus-outline" title={tr('ابعت طلب انضمام')} onPress={onJoin} /> : null}
      <Button testID="send-code" title={tr('ابعت الكود')} onPress={onSubmit} loading={busy} />
      <Text style={styles.under}>{tr('هيوصلك كود من 6 أرقام على إيميلك المتسجّل. لو مفيش إيميل متسجّل، اطلبه من إدارة مشاوير.')}</Text>
      <View style={styles.zoneLine}>
        <Text style={styles.zoneLabel}>{tr('شغّالين دلوقتي في')}</Text>
        <ZoneSign name={tr('حدائق الأهرام')} />
      </View>
      <AppVersion />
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
  const [pasteError, setPasteError] = useState('');

  function type(next: string) {
    setPasteError('');
    onChange(next);
  }

  async function paste() {
    // Reading can be refused (a browser asks first): the same advice serves.
    const copied = await Clipboard!.getStringAsync().catch(() => '');
    const found = codeFromText(copied);
    if (found) type(found);
    else setPasteError(tr('مفيش كود منسوخ. انسخ الكود من الميل الأول، أو اكتبه.'));
  }

  return (
    <Screen width={460} header={<SignInHero role={role} compact />}>
      <Title>{tr('اكتب الكود')}</Title>
      <View style={styles.sentTo}>
        <Text style={styles.sentToText}>{tr('هيوصلك على إيميلك المتسجّل لرقم') + ' '}<Text style={styles.number}>{`\u2066${toLocalEgyptPhone(phone)}\u2069`}</Text>
        </Text>
        <Pressable accessibilityRole="button" onPress={logged('غيّر الرقم', onChangeNumber)} hitSlop={12}>
          <Text style={styles.link}>{tr('غيّر الرقم')}</Text>
        </Pressable>
      </View>
      {/* Only there once the business number is set up (the whatsapp_login_number setting). */}
      {onWhatsApp ? (
        <>
          <Button testID="whatsapp-login" icon="whatsapp" title={waiting ? tr('افتح واتساب تاني') : tr('ادخل بواتساب')} onPress={onWhatsApp} />
          <Text style={styles.under}>
            {waiting ? tr('مستنيين رسالتك. ابعتها وارجع هنا، وهتدخل لوحدك.') : tr('ابعت الرسالة الجاهزة من نفس الرقم وتدخل.')}
          </Text>
          <Text style={styles.under}>{tr('أو اكتب الكود')}</Text>
        </>
      ) : null}
      <CodeBoxes testID="code-input" label={tr('الكود')} value={value} onChangeText={type} />
      {Clipboard ? <Button testID="paste-code" variant="secondary" icon="content-paste" title={tr('لصق الكود')} onPress={paste} /> : null}
      <ErrorText>{pasteError || error}</ErrorText>
      <Button testID="verify-code" variant={onWhatsApp ? 'secondary' : 'primary'} title={tr('دخول')} onPress={onSubmit} loading={busy} />
      <Text style={styles.under}>{tr('الكود ممكن ياخد كام دقيقة، سيب الشاشة دي مفتوحة. لو مفيش إيميل متسجّل، اطلبه من إدارة مشاوير.')}</Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  phone: { minHeight: 58, fontSize: 20 },
  under: { textAlign: 'center', fontFamily: font.regular, fontSize: fontSize.md, color: colors.muted, lineHeight: 22 },
  zoneLine: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: space[2], marginTop: 'auto', paddingTop: space[4] },
  zoneLabel: { fontFamily: font.regular, fontSize: fontSize.md, color: colors.muted },
  sentTo: { alignItems: 'flex-start', gap: space[1] },
  sentToText: { fontFamily: font.regular, fontSize: fontSize.lg, color: colors.muted },
  number: { fontFamily: font.semibold, color: colors.ink },
  link: { fontFamily: font.semibold, fontSize: fontSize.md, color: colors.accent, textDecorationLine: 'underline' },
});
