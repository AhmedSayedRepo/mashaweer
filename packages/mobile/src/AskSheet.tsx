import { useEffect, useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, font, fontSize, glass, radius, space } from './theme';
import { Body, Button, Icon, type IconName } from './ui';
import { tr } from '@mashaweer/shared';

export type Question = { icon: IconName; title: string; lines: string[]; ok: string; later?: string };

let show: ((q: Question, answer: (ok: boolean) => void) => void) | null = null;

/** Asks a question in a sheet from the bottom of the screen: true for the main button, false for anything else. */
export function askSheet(q: Question): Promise<boolean> {
  return new Promise((resolve) => (show ? show(q, resolve) : resolve(false)));
}

/** Where askSheet appears. Mounted once around the app (UpdateBar). */
export function AskSheetHost() {
  const [asked, setAsked] = useState<{ q: Question; answer: (ok: boolean) => void } | null>(null);
  useEffect(() => {
    show = (q, answer) => setAsked({ q, answer });
    return () => {
      show = null;
    };
  }, []);
  if (!asked) return null;
  const { q, answer } = asked;
  function close(ok: boolean) {
    setAsked(null);
    answer(ok);
  }
  return (
    <Modal visible transparent animationType="slide" statusBarTranslucent navigationBarTranslucent onRequestClose={() => close(false)}>
      <View style={styles.scrim}>
        <SafeAreaView edges={['bottom']} style={styles.sheet} testID="ask-sheet">
          <ScrollView bounces={false} contentContainerStyle={styles.body}>
            <View style={styles.icon}>
              <Icon name={q.icon} size={30} />
            </View>
            <Text accessibilityRole="header" style={styles.title}>
              {q.title}
            </Text>
            {q.lines.map((t) => (
              <Body key={t}>{t}</Body>
            ))}
            <View style={styles.buttons}>
              <Button testID="ask-ok" title={q.ok} onPress={() => close(true)} />
              <Button testID="ask-later" variant="quiet" title={q.later ?? tr('مش دلوقتي')} onPress={() => close(false)} />
            </View>
          </ScrollView>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(9, 28, 38, 0.55)' },
  sheet: { width: '100%', maxWidth: 560, alignSelf: 'center', maxHeight: '90%', ...glass.sheet, borderTopStartRadius: radius.lg, borderTopEndRadius: radius.lg },
  body: { padding: space[5], gap: space[3] },
  icon: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.signTint },
  title: { fontFamily: font.bold, fontSize: fontSize.xl, lineHeight: 32, color: colors.ink },
  buttons: { gap: space[1], paddingTop: space[2] },
});
