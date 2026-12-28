import AsyncStorage from '@react-native-async-storage/async-storage';
import { RELEASES, tr } from '@mashaweer/shared';
import * as Updates from 'expo-updates';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { formatDate } from './format';
import { appName, appVersion, logged } from './log';
import { colors, font, fontSize, glass, radius, space, touch } from './theme';
import { Label, Panel } from './ui';
import { releaseNotes, whatsNew, type Seen } from './whats-new';

const KEY = 'mashaweer-seen-version';

/** This version is known: its news doesn't show again. */
async function remember() {
  const now: Seen = { n: RELEASES[0]?.n ?? 0, updateId: Updates.updateId };
  await AsyncStorage.setItem(KEY, JSON.stringify(now)).catch(() => undefined);
}

function Items({ items, color }: { items: string[]; color: string }) {
  return items.map((t) => (
    <View key={t} style={styles.item}>
      <Text style={[styles.itemText, { color }]}>•</Text>
      <Text style={[styles.itemText, { flex: 1, color }]}>{t}</Text>
    </View>
  ));
}

/** Above every screen after an update, until the person has read it. It covers nothing. */
export function WhatsNew() {
  const [items, setItems] = useState<string[] | null>(null);

  useEffect(() => {
    const app = appName();
    if (app !== 'shop' && app !== 'courier' && app !== 'admin_mobile') return;
    AsyncStorage.getItem(KEY).then(
      (saved) => {
        const seen = saved ? (JSON.parse(saved) as Seen) : null;
        const news = whatsNew({ seen, updateId: Updates.updateId, embedded: Updates.isEmbeddedLaunch, app, releases: RELEASES });
        if (news) setItems(news);
        else void remember();
      },
      () => undefined,
    );
  }, []);

  if (!items) return null;
  function close() {
    setItems(null);
    void remember();
  }
  return (
    <SafeAreaView edges={['top']} style={styles.bar} testID="whats-new">
      <View style={styles.head}>
        <Text accessibilityRole="header" style={styles.title}>{tr('التطبيق اتحدّث لآخر نسخة')}</Text>
        <Pressable testID="whats-new-ok" accessibilityRole="button" onPress={logged('تمام، الجديد', close)} style={({ pressed }) => [styles.button, pressed && { opacity: 0.8 }]}>
          <Label style={styles.buttonText}>{tr('تمام')}</Label>
        </Pressable>
      </View>
      <View style={styles.list}>
        <Items items={items.slice(0, 5)} color={colors.onSign} />
      </View>
    </SafeAreaView>
  );
}

/** Which version is running, where there is nothing to open: the sign-in screens. */
export function AppVersion() {
  return <Text style={styles.version}>{tr('نسخة {0}', appVersion())}</Text>;
}

/** Which version is running; tapping it lists what changed in each one. */
export function VersionLine() {
  const [open, setOpen] = useState(false);
  const app = appName();
  const notes = app === 'shop' || app === 'courier' || app === 'admin_mobile' ? releaseNotes(app, RELEASES).slice(0, 10) : [];
  return (
    <View style={{ gap: space[3] }}>
      <Pressable testID="app-version" accessibilityRole="button" aria-expanded={open} onPress={logged('الجديد في التطبيق', () => setOpen(!open))} style={styles.versionRow}>
        <Text style={styles.version}>{tr('نسخة {0}', appVersion())}</Text>
        <Text style={styles.link}>{open ? tr('اقفل') : tr('الجديد في التطبيق')}</Text>
      </Pressable>
      {open
        ? notes.map((r) => (
            <Panel key={r.n} title={formatDate(r.date)}>
              <View testID={`release-${r.n}`}>
                <Items items={r.items} color={colors.ink} />
              </View>
            </Panel>
          ))
        : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { ...glass.notice },
  head: { flexDirection: 'row', alignItems: 'center', gap: space[3], paddingHorizontal: space[4], paddingVertical: space[2] },
  title: { flex: 1, fontFamily: font.bold, fontSize: fontSize.md, lineHeight: 24, color: colors.onSign },
  button: { minHeight: touch, minWidth: 80, paddingHorizontal: space[4], borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceSolid },
  buttonText: { alignSelf: 'stretch', textAlign: 'center', fontFamily: font.bold, fontSize: fontSize.md, color: colors.accent },
  list: { paddingHorizontal: space[4], paddingBottom: space[3] },
  item: { flexDirection: 'row', gap: space[2] },
  itemText: { fontFamily: font.regular, fontSize: fontSize.md, lineHeight: 24 },
  versionRow: { minHeight: touch, alignItems: 'center', justifyContent: 'center' },
  version: { fontFamily: font.regular, fontSize: fontSize.sm, color: colors.muted, textAlign: 'center' },
  link: { fontFamily: font.semibold, fontSize: fontSize.sm, color: colors.accent },
});
