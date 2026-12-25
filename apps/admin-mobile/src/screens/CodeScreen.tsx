import { Body, Button, CodeBoxes, ErrorText, getSupabase, Screen, SignInHero, signOut, Title } from '@mashaweer/mobile';
import { useState } from 'react';

/** The second step of signing in, for admins who turned it on in the web dashboard. */
export function CodeScreen({ onDone }: { onDone: () => void }) {
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function verify() {
    const digits = code.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/\s/g, '');
    if (!/^\d{6}$/.test(digits)) return setError('اكتب الـ 6 أرقام.');
    setBusy(true);
    setError('');
    const { mfa } = getSupabase().auth;
    const { data, error: listError } = await mfa.listFactors();
    let ok = false;
    // The code can come from any of the admin's authenticator apps.
    for (const f of data?.totp ?? []) {
      ok = !(await mfa.challengeAndVerify({ factorId: f.id, code: digits })).error;
      if (ok) break;
    }
    setBusy(false);
    if (ok) return onDone();
    setError(listError ? 'مفيش نت أو السيرفر ما ردّش. جرّب تاني.' : 'الكود غلط أو وقته خلص. اكتب الكود اللي ظاهر دلوقتي.');
  }

  return (
    <Screen header={<SignInHero role="admin" compact />}>
      <Title>كود الدخول</Title>
      <Body muted>افتح تطبيق الأكواد على موبايلك واكتب الـ 6 أرقام اللي قدام Mashaweer.</Body>
      <CodeBoxes testID="code-input" label="الكود" value={code} onChangeText={setCode} onSubmitEditing={verify} />
      <ErrorText>{error}</ErrorText>
      <Button testID="verify-code" title="دخول" onPress={verify} loading={busy} />
      <Button variant="quiet" title="خروج" onPress={signOut} />
    </Screen>
  );
}
