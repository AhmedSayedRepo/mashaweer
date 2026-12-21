import { errorMessageAr, isValidOtp, normalizeEgyptPhone, toLocalEgyptPhone, toWesternDigits } from '@mashaweer/shared';
import { useState } from 'react';
import { getSupabase } from './supabase';
import { Body, Button, ErrorText, Field, Screen, Title } from './ui';

type Props = { role: 'shop' | 'courier'; appTitle: string };

/** Two steps: phone number -> 6-digit SMS code. New numbers are signed up with the given role. */
export function PhoneLogin({ role, appTitle }: Props) {
  const [step, setStep] = useState<'phone' | 'code'>('phone');
  const [phoneInput, setPhoneInput] = useState('');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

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
      setError(error.status === 429 ? 'استنى دقيقة قبل ما تطلب كود جديد.' : errorMessageAr(error));
      return;
    }
    setPhone(normalized);
    setStep('code');
  }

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
      <Screen>
        <Title>{appTitle}</Title>
        <Body muted>ادخل برقم موبايلك، وهيوصلك كود في رسالة.</Body>
        <Field
          testID="phone-input"
          label="رقم الموبايل"
          placeholder="01012345678"
          keyboardType="phone-pad"
          autoComplete="tel"
          value={phoneInput}
          onChangeText={setPhoneInput}
          maxLength={16}
        />
        <ErrorText>{error}</ErrorText>
        <Button testID="send-code" title="ابعت الكود" onPress={sendCode} loading={busy} />
      </Screen>
    );
  }

  return (
    <Screen>
      <Title>اكتب الكود</Title>
      <Body muted>بعتنا كود من 6 أرقام على {`\u2066${toLocalEgyptPhone(phone)}\u2069`}</Body>
      <Field
        testID="code-input"
        label="الكود"
        placeholder="••••••"
        keyboardType="number-pad"
        autoComplete="one-time-code"
        textContentType="oneTimeCode"
        value={code}
        onChangeText={setCode}
        maxLength={6}
      />
      <ErrorText>{error}</ErrorText>
      <Button testID="verify-code" title="دخول" onPress={verify} loading={busy} />
      <Button
        variant="secondary"
        title="غيّر الرقم"
        onPress={() => {
          setStep('phone');
          setCode('');
          setError('');
        }}
      />
    </Screen>
  );
}
