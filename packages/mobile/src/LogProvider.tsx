import { usePathname, useSegments, type ErrorBoundaryProps } from 'expo-router';
import { useEffect } from 'react';
import { Text } from 'react-native';
import { logCode, logError, setLogScreen, startLog } from './log';
import { getSupabase } from './supabase';
import { Body, Button, Screen, StatusNote } from './ui';
import type { Json, LogApp } from '@mashaweer/shared';
import { tr } from '@mashaweer/shared';

/** Starts the log for this app. Call at the top level of the root layout file. */
export function startAppLog(app: LogApp) {
  startLog(app, async (context, events) => {
    const { error, status } = await getSupabase().rpc('log_events', { p_context: context as Json, p_events: events as unknown as Json });
    // No answer, a server fault or an expired sign-in: keep the events and try again later.
    return !error || (status >= 400 && status < 500 && status !== 401 && status !== 429);
  });
}

/** Keeps the log's current screen up to date. Render once inside the root layout. */
export function LogScreens() {
  const segments: string[] = useSegments();
  const path = usePathname();
  // "/track/[id]", without the (tabs) groups, so the same screen always has the same name.
  const name = `/${segments.filter((s) => !s.startsWith('(')).join('/')}`;
  useEffect(() => setLogScreen(name, path), [name, path]);
  return null;
}

/** What the user sees instead of a blank screen when a screen breaks. Export from the root layout as ErrorBoundary. */
export function AppErrorScreen({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => logError('crash.screen', error, undefined, 'fatal'), [error]);
  return (
    <Screen sign={{ title: tr('مشاوير') }}>
      <StatusNote tone="danger" title={tr('حصلت مشكلة في الشاشة دي')}>{tr('المشكلة اتبعتت للإدارة لوحدها. جرّب تاني، ولو فضلت كلّم الإدارة وقولهم الكود ده.')}</StatusNote>
      <Body>{tr('كود المشكلة:') + ' '}<Text testID="support-code" selectable>{logCode()}</Text>
      </Body>
      <Button testID="retry" title={tr('جرّب تاني')} onPress={retry} />
    </Screen>
  );
}
