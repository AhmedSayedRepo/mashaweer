import { colors, InfoRow, glass } from '@mashaweer/mobile';
import { LOG_RANGES, logEventAr, supportCode, whoIs, type LogRange, tr } from '@mashaweer/shared';
import { View } from 'react-native';
import type { LogRow } from '../lib/data';
import { appName, LogItem } from '../ui/logs';
import { AppHeader, Empty, LoadError, Page, PhoneLink, Section, Spinner } from '../ui/kit';

/** Every time one problem happened. */
export function ProblemScreen({ events, range, error, onBack, onOpenSession }: { events: LogRow[] | null; range: LogRange; error?: boolean; onBack: () => void; onOpenSession: (id: string) => void }) {
  const last = events?.[0];
  return (
    <View style={{ flex: 1, ...glass.page }}>
      <AppHeader title={last ? logEventAr(last.event) : tr('مشكلة')} meta={last ? `${appName(last.app)} · ${LOG_RANGES[range].label}` : undefined} onBack={onBack} />
      <Page>
        <LoadError show={!!error} />
        {!events ? (
          error ? null : <Spinner />
        ) : (
          <Section title={tr('كل المرات')} count={events.length}>
            {events.length === 0 ? <Empty title={tr('مفيش مرات في الفترة دي')} /> : null}
            {events.map((e) => (
              <LogItem key={e.id} row={e} onSession={onOpenSession} />
            ))}
          </Section>
        )}
      </Page>
    </View>
  );
}

/** One run of an app from start to end: what the person did, step by step. */
export function SessionScreen({ id, events, error, onBack }: { id: string; events: LogRow[] | null; error?: boolean; onBack: () => void }) {
  // Sign-in can happen partway through, so take the first event that has a person.
  const known = events?.find((e) => e.profiles) ?? events?.[0];
  const device = events?.find((e) => e.device);
  return (
    <View style={{ flex: 1, ...glass.page }}>
      <AppHeader title={known ? whoIs(known) : tr('جلسة')} meta={known ? appName(known.app) : undefined} onBack={onBack} />
      <Page>
        <LoadError show={!!error} />
        {!events ? (
          error ? null : <Spinner />
        ) : (
          <>
            <Section title={tr('خطوات الجلسة')}>
              <View style={{ padding: 16, gap: 10 }}>
                <InfoRow label={tr('الجهاز والنسخة')}>{[device?.device ?? '—', device?.app_version ? `v${device.app_version}` : null].filter(Boolean).join(' · ')}</InfoRow>
                <InfoRow label={tr('كود المشكلة')}>{supportCode(id)}</InfoRow>
                <PhoneLink value={known?.profiles?.phone} />
              </View>
            </Section>
            <Section title={tr('الخطوات بالترتيب')} count={events.length}>
              {events.length === 0 ? <Empty title={tr('مفيش خطوات متسجّلة')} /> : null}
              {events.map((e) => (
                <LogItem key={e.id} row={e} inSession />
              ))}
            </Section>
          </>
        )}
      </Page>
    </View>
  );
}
