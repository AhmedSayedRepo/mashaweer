import AsyncStorage from '@react-native-async-storage/async-storage';
import { AUTO_LOGOUT_MIN_IDLE, autoLogoutSetting, idleTooLong, type AutoLogoutWho } from '@mashaweer/shared';
import { useEffect, useRef, type ReactNode } from 'react';
import { AppState, View } from 'react-native';
import { signOutHere, useAuth } from './auth';
import { logEvent } from './log';
import { getSupabase } from './supabase';

const SETTING_KEY = 'mashaweer-auto-logout';
const seenKey = (userId: string) => `mashaweer-last-touch:${userId}`;

/** The setting now, or the one seen last when there is no network. */
async function readSetting() {
  const request = getSupabase().from('app_settings').select('value').eq('key', 'auto_logout').maybeSingle();
  const answer = await Promise.race([request, new Promise<null>((r) => setTimeout(() => r(null), 5000))]);
  if (answer && !answer.error) {
    await AsyncStorage.setItem(SETTING_KEY, JSON.stringify(answer.data?.value ?? null));
    return autoLogoutSetting(answer.data?.value);
  }
  return autoLogoutSetting(JSON.parse((await AsyncStorage.getItem(SETTING_KEY)) ?? 'null'));
}

/**
 * Signs this phone out after it was left alone for the time the admin chose. Looked at when the app
 * is opened and every minute while it is in front. `busy` keeps someone in who is in the middle of
 * work; when it can't tell, it says so by throwing, and they stay.
 */
export function AutoLogout({ who, busy, children }: { who: AutoLogoutWho; busy?: (userId: string) => Promise<boolean>; children: ReactNode }) {
  const user = useAuth().session?.user;
  const userId = user?.id;
  const signedInAt = Date.parse(user?.last_sign_in_at ?? '') || 0;
  const touched = useRef(0);
  const written = useRef(0);
  const looking = useRef(true);
  const work = useRef(busy);
  work.current = busy;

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
    touched.current = 0;
    looking.current = true;

    async function look(opened: boolean) {
      if (asking) return;
      asking = true;
      if (opened) looking.current = true;
      try {
        const now = Date.now();
        // Nothing saved yet (the first run with this): counted from now.
        const stored = touched.current || Number(await AsyncStorage.getItem(seenKey(userId!))) || now;
        // Signing in is a touch too.
        const last = Math.max(stored, signedInAt);
        let out = false;
        if (now - last >= AUTO_LOGOUT_MIN_IDLE * 60_000) {
          const setting = await readSetting();
          out = !!setting && setting[who] && idleTooLong(setting, last, now) && !(await (work.current?.(userId!) ?? false));
        }
        // Touched while the minute's look was asking: they are here.
        if (!current || (!opened && touched.current > last)) return;
        if (out) {
          logEvent('info', 'auth.idle_signed_out');
          await signOutHere();
          return;
        }
        // Opening the app is using it; the minute's look is not.
        touched.current = opened ? Date.now() : last;
        if (opened || !written.current) keep(userId!, touched.current);
      } catch {
        // No answer: stays signed in, and is asked again in a minute.
      } finally {
        asking = false;
        looking.current = false;
      }
    }

    void look(true);
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') void look(false);
    }, 60_000);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void look(true);
      else if (touched.current) keep(userId, touched.current);
    });
    return () => {
      current = false;
      clearInterval(timer);
      sub.remove();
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
    </View>
  );
}
