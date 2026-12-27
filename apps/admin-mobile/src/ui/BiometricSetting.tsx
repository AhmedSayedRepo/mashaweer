import { colors, space, useAuth } from '@mashaweer/mobile';
import { useEffect, useState } from 'react';
import { AppState, View } from 'react-native';
import { askBiometric, biometricOn, biometricState, canStayAfterLogout, forgetKept, setBiometricOn, setProven, type BiometricState } from '../lib/biometric';
import { Muted, Note, Section, SwitchRow } from './kit';
import { tr } from '@mashaweer/shared';

/** The switch for opening the app with a fingerprint, for this account on this phone. */
export function BiometricSetting() {
  const userId = useAuth().session?.user.id;
  const [state, setState] = useState<BiometricState | null>(null);
  const [on, setOn] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const look = () => void biometricState().then(setState);
    look();
    // Coming back from the phone's settings with a fingerprint just saved.
    const sub = AppState.addEventListener('change', (s) => s === 'active' && look());
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (userId) void biometricOn(userId).then(setOn);
  }, [userId]);

  if (!userId || !state || state === 'none') return null;

  async function change(value: boolean) {
    if (!userId) return;
    setError('');
    // Turning it on tries it once, so that a phone which can't read the finger never locks the app.
    if (value && !(await askBiometric(tr('أكّد ببصمتك')))) return setError(tr('البصمة ما اتأكدتش. جرّب تاني.'));
    setProven(true);
    await setBiometricOn(userId, value);
    if (!value) await forgetKept();
    setOn(value);
  }

  return (
    <Section title={tr('الدخول بالبصمة')}>
      <View style={{ padding: space[4], gap: space[3] }}>
        {state === 'ready' ? (
          <SwitchRow
            title={tr('افتح التطبيق بالبصمة أو الوش')}
            hint={
              canStayAfterLogout()
                ? tr('على الموبايل ده بس. بعد الخروج كمان تدخل بالبصمة، من غير كلمة سر ولا كود.')
                : tr('على الموبايل ده بس. لو خرجت من الحساب هتدخل بكلمة السر.')
            }
            value={on}
            onChange={(v) => void change(v)}
          />
        ) : (
          <Muted>{state === 'update' ? tr('محتاجة نسخة جديدة من التطبيق تتسطّب على الموبايل.') : tr('سجّل بصمتك أو وشك في إعدادات الموبايل الأول.')}</Muted>
        )}
        {error ? <Note tone="bad">{error}</Note> : null}
      </View>
    </Section>
  );
}
