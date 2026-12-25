import { Body, Button, ErrorText, Field, getSupabase, Panel, Screen, Title } from '@mashaweer/mobile';
import { useState } from 'react';
import { Linking, View } from 'react-native';
import { setProven } from '../lib/biometric';

/** The dashboard sends the email and takes the new password; it works for this app too. */
const FORGOT_URL = 'https://mashaweer-admin.vercel.app/forgot';

/** Admins sign in with the same email and password as the web dashboard. */
export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function signIn() {
    if (!email.trim() || !password) return setError('اكتب الإيميل وكلمة السر.');
    setBusy(true);
    setError('');
    // Said before asking: the session arrives before the answer does, and must not be held behind the fingerprint.
    setProven(true);
    const { error: err } = await getSupabase().auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (err) setProven(false);
    if (err) setError('الإيميل أو كلمة السر غلط.');
  }

  return (
    <Screen
      sign={{ title: 'مشاوير', sub: 'الإدارة', tagline: 'تابع الأوردرات والطيارين والمحلات من موبايلك.' }}
    >
      <View style={{ gap: 8 }}>
        <Title>دخول الأدمن</Title>
        <Body muted>نفس الإيميل وكلمة السر بتوع لوحة الأدمن على الويب.</Body>
      </View>
      <Panel>
        <Field
          testID="email-input"
          label="الإيميل"
          placeholder="name@example.com"
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          ltr
          value={email}
          onChangeText={setEmail}
        />
        <Field
          testID="password-input"
          label="كلمة السر"
          secureTextEntry
          autoComplete="password"
          ltr
          value={password}
          onChangeText={setPassword}
          onSubmitEditing={signIn}
        />
        <ErrorText>{error}</ErrorText>
        <Button testID="sign-in" title="دخول" onPress={signIn} loading={busy} />
        <Button testID="forgot-password" variant="quiet" title="نسيت كلمة السر؟" onPress={() => void Linking.openURL(FORGOT_URL).catch(() => {})} />
      </Panel>
    </Screen>
  );
}
