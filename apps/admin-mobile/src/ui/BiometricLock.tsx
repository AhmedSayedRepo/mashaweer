import { Button, colors, ErrorText, font, fontSize, Icon, Loading, radius, Screen, SignInHero, signOutHere, useAuth } from '@mashaweer/mobile';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, Modal, StyleSheet, Text, View } from 'react-native';
import { askBiometric, biometricOn, biometricState, setProven, useProven } from '../lib/biometric';
import { tr } from '@mashaweer/shared';

/** A short trip (a phone call, copying an address) does not lock the app again. */
const LOCK_AFTER_MS = 2 * 60_000;

/**
 * Holds the app behind the fingerprint, for an account that turned that on on this phone. It asks when
 * the app is opened with a session it kept, and after being away; not after the password was just typed.
 */
export function BiometricLock({ children }: { children: ReactNode }) {
  const userId = useAuth().session?.user.id;
  const loading = useAuth().loading;
  const proven = useProven();
  const [read, setRead] = useState<{ userId: string; on: boolean } | null>(null);
  const [shown, setShown] = useState(false);
  const had = useRef(false);

  useEffect(() => {
    let leftAt: number | null = null;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') leftAt = Date.now();
      if (state !== 'active') return;
      if (leftAt !== null && Date.now() - leftAt >= LOCK_AFTER_MS) setProven(false);
      leftAt = null;
    });
    return () => sub.remove();
  }, []);

  // Signing out ends it: the next session that is found kept is asked about again.
  useEffect(() => {
    if (had.current && !userId) setProven(false);
    had.current = !!userId;
  }, [userId]);

  // Read again each time it is needed, as the switch may have changed since.
  useEffect(() => {
    if (!userId || proven) return;
    let current = true;
    void biometricOn(userId).then((on) => current && setRead({ userId, on }));
    return () => {
      current = false;
      setRead(null);
    };
  }, [userId, proven]);

  const on = read && read.userId === userId ? read.on : null;
  // Until the switch has been read, nothing of the account is drawn.
  const locked = loading || (!!userId && !proven && on !== false);
  if (!locked && !shown) setShown(true);

  if (!shown) return on ? <LockScreen /> : <Loading />;
  return (
    <>
      {children}
      {/* Over the screens rather than instead of them, so that unlocking finds them as they were. */}
      <Modal visible={!!userId && !proven && on === true} animationType="none" onRequestClose={() => {}}>
        <LockScreen />
      </Modal>
    </>
  );
}

function LockScreen() {
  const [problem, setProblem] = useState('');
  const asking = useRef(false);

  async function unlock() {
    if (asking.current) return;
    asking.current = true;
    setProblem('');
    const state = await biometricState();
    if (state !== 'ready') setProblem(tr('البصمة مش متاحة على الموبايل دلوقتي. ادخل بكلمة السر.'));
    else if (await askBiometric(tr('افتح مشاوير أدمن'))) setProven(true);
    asking.current = false;
  }

  // The prompt comes up by itself; the button is for trying again.
  useEffect(() => {
    void unlock();
  }, []);

  return (
    <Screen header={<SignInHero role="admin" />}>
      <View style={styles.middle}>
        <View style={styles.finger}>
          <Icon name="fingerprint" size={56} />
        </View>
        <Text accessibilityRole="header" style={styles.title}>{tr('التطبيق مقفول')}</Text>
        <Text style={styles.how}>{tr('افتحه ببصمتك أو بوشك.')}</Text>
      </View>
      <ErrorText>{problem}</ErrorText>
      <Button testID="unlock" icon="fingerprint" title={tr('افتح بالبصمة')} onPress={() => void unlock()} />
      <Button testID="use-password" variant="quiet" title={tr('ادخل بكلمة السر')} onPress={() => void signOutHere()} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  middle: { alignItems: 'center', gap: 8 },
  finger: { width: 96, height: 96, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.signTint },
  title: { fontFamily: font.heavy, fontSize: fontSize['2xl'], color: colors.ink },
  how: { fontFamily: font.regular, fontSize: fontSize.lg, color: colors.muted },
});
