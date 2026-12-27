import AsyncStorage from '@react-native-async-storage/async-storage';
import { AUTO_LOGOUT_MIN_IDLE, autoLogoutSetting, idleTooLong, tr, type AutoLogout as Setting, type AutoLogoutWho } from '@mashaweer/shared';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, Modal, View } from 'react-native';
import { signOutHere, useAuth } from './auth';
import { idleCheck } from './idle-check';
import { logEvent } from './log';
import { getSupabase } from './supabase';
import { Button, Loading, Screen, StatusNote } from './ui';

const SETTING_KEY = 'mashaweer-auto-logout';
const WORK_KEY = 'mashaweer-at-work';
const seenKey = (userId: string) => `mashaweer-last-touch:${userId}`;
const WAIT_MS = 5000;
/** How often it asks again while the screens wait for an answer. */
const RETRY_MS = 10_000;
/** A note that someone is at work is for that day. */
const WORK_MS = 24 * 60 * 60_000;

/** The setting this phone read last. Undefined: not read from storage yet, or never read at all. */
let known: Setting | null | undefined;

async function knownSetting() {
  if (known !== undefined) return known;
  const saved = await AsyncStorage.getItem(SETTING_KEY);
  if (known === undefined && saved !== null) known = autoLogoutSetting(JSON.parse(saved));
  return known;
}

/** The setting now, also kept for when there is no network. Undefined without an answer. */
async function askSetting(): Promise<Setting | null | undefined> {
  const request = getSupabase().from('app_settings').select('value').eq('key', 'auto_logout').maybeSingle();
  const answer = await Promise.race([request, new Promise<null>((r) => setTimeout(() => r(null), WAIT_MS))]);
  if (!answer || answer.error) return undefined;
  known = autoLogoutSetting(answer.data?.value);
  await AsyncStorage.setItem(SETTING_KEY, JSON.stringify(answer.data?.value ?? null)).catch(() => {});
  return known;
}

type Work = { userId: string; at: number };
let work: Work | null | undefined;

/** The person is here now, for a session that was just brought back. */
export async function noteTouch(userId: string): Promise<void> {
  await AsyncStorage.setItem(seenKey(userId), String(Date.now())).catch(() => {});
}

/** The app says whether this person is at work, so that a phone with no network doesn't stop them in the middle of it. */
export async function noteWorking(userId: string, working: boolean): Promise<void> {
  work = working ? { userId, at: Date.now() } : null;
  await (work ? AsyncStorage.setItem(WORK_KEY, JSON.stringify(work)) : AsyncStorage.removeItem(WORK_KEY)).catch(() => {});
}

async function notedWorking(userId: string): Promise<boolean> {
  if (work === undefined) work = JSON.parse((await AsyncStorage.getItem(WORK_KEY)) ?? 'null') as Work | null;
  return work?.userId === userId && Date.now() - work.at < WORK_MS;
}

/**
 * Signs this phone out after it was left alone for the time the admin chose. Looked at when the app
 * is opened and every minute while it is in front. `busy` keeps someone in who is in the middle of
 * work; when it can't tell, it says so by throwing. Until there is an answer the screens are covered
 * and touches don't count as using the app.
 */
export function AutoLogout({
  who,
  busy,
  instead,
  children,
}: {
  who: AutoLogoutWho;
  busy?: (userId: string) => Promise<boolean>;
  /** True when it has put something else in the way of the screens, so there is no signing out. */
  instead?: (userId: string) => Promise<boolean>;
  children: ReactNode;
}) {
  const user = useAuth().session?.user;
  const userId = user?.id;
  const signedInAt = Date.parse(user?.last_sign_in_at ?? '') || 0;
  /** asking: an answer is on its way. unknown: none came. */
  const [cover, setCover] = useState<'asking' | 'unknown' | null>(null);
  const touched = useRef(0);
  const written = useRef(0);
  const looking = useRef(true);
  const again = useRef<() => void>(() => {});
  const isBusy = useRef(busy);
  isBusy.current = busy;
  const other = useRef(instead);
  other.current = instead;

  function keep(userKey: string, at: number) {
    written.current = at;
    void AsyncStorage.setItem(seenKey(userKey), String(at)).catch(() => {});
  }

  function touch() {
    // A touch while the question is being asked must not answer it.
    if (!userId || looking.current) return;
    touched.current = Date.now();
    if (touched.current - written.current > 30_000) keep(userId, touched.current);
  }

  useEffect(() => {
    if (!userId) return;
    let current = true;
    let asking = false;
    let turn = 0;
    let lookedAt = Date.now();
    touched.current = 0;
    written.current = 0;
    looking.current = true;

    /** Whether the person is at work; an answer that takes too long is no answer. */
    async function askBusy() {
      if (!isBusy.current) return false;
      const yes = await Promise.race([isBusy.current(userId!), new Promise<never>((_, no) => setTimeout(() => no(new Error('no answer')), WAIT_MS))]);
      if (!yes) void noteWorking(userId!, false);
      return yes;
    }

    async function look(opened: boolean) {
      // Opening the app starts over: a question asked before it was left is an old one.
      if (asking && !opened) return;
      asking = true;
      lookedAt = Date.now();
      const mine = ++turn;
      const old = () => !current || mine !== turn;
      // An opening that nobody could answer is still that opening when it is asked about again.
      const opening = opened || looking.current;
      looking.current = opening;
      try {
        const now = Date.now();
        // Nothing saved yet (the first run with this): counted from now.
        const stored = touched.current || Number(await AsyncStorage.getItem(seenKey(userId!))) || now;
        // Signing in is a touch too.
        const last = Math.max(stored, signedInAt);
        let answer: 'in' | 'out' | 'unknown' = 'in';
        if (now - last >= AUTO_LOGOUT_MIN_IDLE * 60_000) {
          const due = (s: Setting | null) => !!s && s[who] && idleTooLong(s, last, now);
          const setting = await knownSetting();
          const atWork = await notedWorking(userId!);
          if (old()) return;
          if (opening && !atWork && (setting === undefined || due(setting))) setCover((c) => c ?? 'asking');
          answer = await idleCheck({ due, known: setting, atWork, ask: askSetting, busy: askBusy });
        } else if ((await knownSetting()) === undefined) {
          // So that the phone knows it the next time, network or not.
          void askSetting().catch(() => {});
        }
        if (old()) return;
        // Touched while the minute's look was asking: they are here.
        if (!opening && touched.current > last) return;
        if (answer === 'unknown') {
          looking.current = true;
          setCover('unknown');
          return;
        }
        if (answer === 'out' && other.current && (await other.current(userId!))) {
          answer = 'in';
          if (old()) return;
          // What stands in the way now has its own clock.
          touched.current = Date.now();
          keep(userId!, touched.current);
          looking.current = false;
          setCover(null);
          return;
        }
        if (answer === 'out') {
          // Touches don't bring back someone who is being signed out.
          looking.current = true;
          setCover('asking');
          logEvent('info', 'auth.idle_signed_out');
          await signOutHere();
          return;
        }
        // Opening the app is using it; the minute's look is not.
        touched.current = opening ? Date.now() : last;
        if (opening || !written.current) keep(userId!, touched.current);
        looking.current = false;
        setCover(null);
      } catch {
        // The phone's own storage did not answer.
        if (old()) return;
        looking.current = true;
        setCover('unknown');
      } finally {
        if (mine === turn) asking = false;
      }
    }

    again.current = () => void look(true);
    void look(true);
    const timer = setInterval(() => {
      if (AppState.currentState !== 'active') return;
      if (looking.current || Date.now() - lookedAt >= 60_000) void look(false);
    }, RETRY_MS);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void look(true);
      else if (touched.current && !looking.current) keep(userId, touched.current);
    });
    return () => {
      current = false;
      clearInterval(timer);
      sub.remove();
      setCover(null);
    };
  }, [userId, signedInAt, who]);

  return (
    <View
      style={{ flex: 1 }}
      onStartShouldSetResponderCapture={() => {
        touch();
        return false;
      }}>
      {children}
      {/* Over the screens rather than instead of them, so that an answer finds them as they were. */}
      <Modal visible={!!userId && cover !== null} animationType="none" onRequestClose={() => {}}>
        {cover === 'unknown' ? (
          <Screen sign={{ title: tr('مشاوير') }}>
            <StatusNote testID="idle-waiting" tone="warning" title={tr('محتاجين النت لحظة')}>{tr('التطبيق اتساب فترة من غير استخدام. شغّل النت وهيفتح لوحده، أو اخرج وادخل من الأول.')}</StatusNote>
            <Button testID="idle-retry" title={tr('جرّب تاني')} onPress={() => again.current()} />
            <Button testID="idle-sign-out" variant="quiet" title={tr('خروج')} onPress={() => void signOutHere()} />
          </Screen>
        ) : (
          <Loading />
        )}
      </Modal>
    </View>
  );
}
