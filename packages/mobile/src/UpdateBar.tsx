import { useUpdates } from 'expo-updates';
import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, AppState, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { logged, appVersion } from './log';
import { colors, font, fontSize, radius, space, touch } from './theme';
import { cameBack, lookForUpdate, markOpened, startUpdate, startUpdateIfFree } from './updates';

/**
 * Wraps the whole app. A downloaded version starts by itself while the app is being opened, unless a
 * screen holds it (useHoldUpdate). Later than that, a bar above every screen offers it instead:
 * a restart in the middle of something could wipe it.
 */
export function UpdateBar({ children }: { children: ReactNode }) {
  const { isUpdatePending, downloadedUpdate } = useUpdates();
  const updateId = isUpdatePending ? downloadedUpdate?.updateId : undefined;

  useEffect(() => {
    // The first look, at launch, is done by expo-updates itself.
    let leftAt = Date.now();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') leftAt = Date.now();
      if (state !== 'active') return;
      if (cameBack(Date.now() - leftAt)) markOpened();
      leftAt = Date.now();
      void lookForUpdate();
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (!updateId) return;
    const timer = setInterval(() => void startUpdateIfFree(updateId), 1000);
    return () => clearInterval(timer);
  }, [updateId]);

  return (
    <View style={styles.page}>
      {isUpdatePending ? <UpdateNotice onStart={startUpdate} /> : null}
      {/* Measures again under the bar, so the screens don't leave room for the status bar twice. */}
      <SafeAreaProvider style={styles.page}>{children}</SafeAreaProvider>
    </View>
  );
}

export function UpdateNotice({ onStart }: { onStart: () => Promise<boolean> }) {
  const [state, setState] = useState<'ready' | 'starting' | 'failed'>('ready');
  async function start() {
    setState('starting');
    if (!(await onStart())) setState('failed');
  }
  return (
    <SafeAreaView edges={['top']} style={styles.bar}>
      <View style={styles.row}>
        <Text accessibilityRole="alert" style={styles.text}>
          {state === 'failed' ? 'ما اشتغلش. اقفل التطبيق خالص وافتحه تاني.' : 'فيه نسخة جديدة من التطبيق'}
        </Text>
        <Pressable
          testID="start-update"
          accessibilityRole="button"
          accessibilityState={{ busy: state === 'starting' }}
          disabled={state === 'starting'}
          onPress={logged('حدّث دلوقتي', start)}
          style={({ pressed }) => [styles.button, pressed && { opacity: 0.8 }]}
        >
          {state === 'starting' ? <ActivityIndicator color={colors.sign} /> : <Text style={styles.buttonText}>حدّث دلوقتي</Text>}
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

/** Which version is running, to compare with the one that was published. */
export function VersionLine() {
  return (
    <Text testID="app-version" style={styles.version}>
      نسخة {appVersion()}
    </Text>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  bar: { backgroundColor: colors.signDeep },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3], paddingHorizontal: space[4], paddingVertical: space[2] },
  text: { flex: 1, fontFamily: font.semibold, fontSize: fontSize.md, lineHeight: 22, color: colors.onSign },
  button: {
    minHeight: touch,
    minWidth: 112,
    paddingHorizontal: space[4],
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  buttonText: { fontFamily: font.bold, fontSize: fontSize.md, color: colors.sign },
  version: { fontFamily: font.regular, fontSize: fontSize.sm, color: colors.muted, textAlign: 'center' },
});
