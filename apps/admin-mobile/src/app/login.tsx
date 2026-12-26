import { Body, Button, ErrorText, Field, getSupabase, Screen, SignInHero, Title } from '@mashaweer/mobile';
import { useState } from 'react';
import { Linking, View } from 'react-native';
import { setProven } from '../lib/biometric';
import { tr } from '@mashaweer/shared';

/** The dashboard sends the email and takes the new password; it works for this app too. */
const FORGOT_URL = 'https://mashaweer-admin.vercel.app/forgot';

/** Admins sign in with the same email and password as the web dashboard. */
export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function signIn() {
    if (!email.trim() || !password) return setError(tr('اكتب الإيميل وكلمة السر.'));
    setBusy(true);
    setError('');
    // Said before asking: the session arrives before the answer does, and must not be held behind the fingerprint.
    setProven(true);
    const { error: err } = await getSupabase().auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (err) setProven(false);
    if (err) setError(tr('الإيميل أو كلمة السر غلط.'));
  }

  return (
    <Screen header={<SignInHero role="admin" />}>
      <View style={{ gap: 4 }}>
        <Title>{tr('دخول الأدمن')}</Title>
        <Body muted>{tr('نفس حساب لوحة الويب.')}</Body>
      </View>
      <Field
        testID="email-input"
        label={tr('الإيميل')}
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
        label={tr('كلمة السر')}
        secureTextEntry
        autoComplete="password"
        ltr
        value={password}
        onChangeText={setPassword}
        onSubmitEditing={signIn}
      />
      <ErrorText>{error}</ErrorText>
      <Button testID="sign-in" title={tr('دخول')} onPress={signIn} loading={busy} />
      <Button testID="forgot-password" variant="quiet" title={tr('نسيت كلمة السر؟')} onPress={() => void Linking.openURL(FORGOT_URL).catch(() => {})} />
    </Screen>
  );
}
