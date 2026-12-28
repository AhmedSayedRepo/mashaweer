import { useUpdates } from 'expo-updates';
import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { ActivityIndicator, AppState, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { apkState, checkApk, leaveApk, pressApk, subscribeApk, type ApkState, type ApkStep } from './apk-update';
import { AskSheetHost } from './AskSheet';
import { logged } from './log';
import { colors, font, fontSize, glass, radius, scheme, schemeNow, space, touch } from './theme';
import { cameBack, lookForUpdate, markOpened, restartIfFree, startUpdate, startUpdateIfFree } from './updates';
import { Label } from './ui';
import { WhatsNew } from './WhatsNew';
import { tr } from '@mashaweer/shared';

/**
 * Wraps the whole app. A downloaded version starts by itself while the app is being opened, unless a
 * screen holds it (useHoldUpdate). Later than that, a bar above every screen offers it instead:
 * a restart in the middle of something could wipe it.
 *
 * A newer APK (apk-update.ts) comes first: it is installed when the person leaves the app, or from the bar.
 */
export function UpdateBar({ children }: { children: ReactNode }) {
  const { isUpdatePending, downloadedUpdate } = useUpdates();
  const updateId = isUpdatePending ? downloadedUpdate?.updateId : undefined;
  const apk = useSyncExternalStore(subscribeApk, apkState, apkState);

  useEffect(() => {
    void checkApk();
    // A shop can keep the app on screen all day. checkApk asks the server at most every ten minutes.
    const timer = setInterval(() => void checkApk(), 60_000);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void checkApk();
      if (state === 'background') void leaveApk();
    });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, []);

  useEffect(() => {
    // The first look, at launch, is done by expo-updates itself.
    let leftAt = Date.now();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') leftAt = Date.now();
      if (state !== 'active') return;
      if (cameBack(Date.now() - leftAt)) {
        markOpened();
        // Evening or morning came while the app was away, or the phone changed its dark mode.
        if (schemeNow() !== scheme) void restartIfFree();
      }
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
      {apk ? <ApkNotice state={apk} onPress={pressApk} /> : isUpdatePending ? <UpdateNotice onStart={startUpdate} /> : <WhatsNew />}
      {/* Measures again under the bar, so the screens don't leave room for the status bar twice. */}
      <SafeAreaProvider style={styles.page}>{children}</SafeAreaProvider>
      <AskSheetHost />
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
    <Notice
      testID="start-update"
      text={state === 'failed' ? tr('ما اشتغلش. اقفل التطبيق خالص وافتحه تاني.') : tr('فيه نسخة جديدة من التطبيق')}
      button={tr('حدّث دلوقتي')}
      busy={state === 'starting'}
      onPress={logged('حدّث دلوقتي', start)}
    />
  );
}

/** What the bar says about a newer APK, and what its button does. */
export function apkWords({ apk, step }: ApkState): { text: string; button: string; busy: boolean } {
  const words: Record<ApkStep, [string, string]> = {
    browser: [tr('نزلت نسخة {0} من التطبيق', apk.version), tr('نزّلها')],
    allow: [tr('نسخة {0} نزلت. اسمح مرة واحدة إن التطبيق يحدّث نفسه.', apk.version), tr('اسمح')],
    get: [tr('نزلت نسخة {0} من التطبيق', apk.version), tr('حدّث دلوقتي')],
    downloading: [tr('بننزّل نسخة {0}…', apk.version), tr('حدّث دلوقتي')],
    ready: [tr('نسخة {0} جاهزة. التطبيق هيقفل ويتحدّث.', apk.version), tr('حدّث دلوقتي')],
    asked: [tr('نسخة {0} جاهزة. التطبيق هيقفل ويتحدّث.', apk.version), tr('حدّث دلوقتي')],
    installing: [tr('بنحدّث لنسخة {0}…', apk.version), tr('حدّث دلوقتي')],
    failed: [tr('ما اتحدّثش من هنا. نزّل نسخة {0} من المتصفح.', apk.version), tr('نزّلها')],
  };
  const [text, button] = words[step];
  return { text, button, busy: step === 'downloading' || step === 'installing' };
}

export function ApkNotice({ state, onPress }: { state: ApkState; onPress: () => Promise<void> }) {
  const words = apkWords(state);
  return <Notice testID="apk-update" {...words} onPress={logged('تحديث النسخة', () => void onPress())} />;
}

function Notice({ testID, text, button, busy, onPress }: { testID: string; text: string; button: string; busy: boolean; onPress: () => void }) {
  return (
    <SafeAreaView edges={['top']} style={styles.bar}>
      <View style={styles.row}>
        <Text accessibilityRole="alert" style={styles.text}>
          {text}
        </Text>
        <Pressable
          testID={testID}
          accessibilityRole="button"
          accessibilityState={{ busy }}
          disabled={busy}
          onPress={onPress}
          style={({ pressed }) => [styles.button, pressed && { opacity: 0.8 }]}
        >
          {busy ? <ActivityIndicator color={colors.accent} /> : <Label style={styles.buttonText}>{button}</Label>}
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  bar: { ...glass.notice },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3], paddingHorizontal: space[4], paddingVertical: space[2] },
  text: { flex: 1, fontFamily: font.semibold, fontSize: fontSize.md, lineHeight: 22, color: colors.onSign },
  button: {
    minHeight: touch,
    minWidth: 112,
    paddingHorizontal: space[4],
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceSolid,
  },
  buttonText: { alignSelf: 'stretch', textAlign: 'center', fontFamily: font.bold, fontSize: fontSize.md, color: colors.accent },
});
