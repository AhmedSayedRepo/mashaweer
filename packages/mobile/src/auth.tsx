import type { Session } from '@supabase/supabase-js';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { clearNotifications, dropSession, endSession } from './end-session';
import { flushLog, logEvent, logStep, setLogUser } from './log';
import { forgetPushToken } from './push-token';
import { getSupabase } from './supabase';

type AuthState = { session: Session | null; loading: boolean };
const AuthContext = createContext<AuthState>({ session: null, loading: true });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ session: null, loading: true });

  useEffect(() => {
    const supabase = getSupabase();
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) setLogUser(data.session.user.id);
      setState({ session: data.session, loading: false });
    });
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') {
        logEvent('info', 'auth.signed_out');
        void clearNotifications();
      } else logStep(`auth ${event}`);
      setLogUser(session?.user.id ?? null);
      setState({ session, loading: false });
    });
    return () => data.subscription.unsubscribe();
  }, []);

  return <AuthContext.Provider value={state}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  return useContext(AuthContext);
}

/** What still needs the session: this phone's notifications, and the log lines not sent yet. It never waits long. */
async function lastWords() {
  await forgetPushToken();
  await Promise.race([flushLog(), new Promise((resolve) => setTimeout(resolve, 2000))]);
}

export async function signOut() {
  await lastWords();
  await endSession('global');
}

/** Signs out this phone only. Works without a network too, so a person can always get back to the sign-in page. */
export async function signOutHere() {
  await lastWords();
  await endSession('local');
}

/**
 * Signs this phone out while the session stays good on the server, after `keep` has put it somewhere
 * safe. When `keep` says no, it is an ordinary sign-out.
 */
export async function signOutKeeping(keep: (session: Session) => Promise<boolean>) {
  await lastWords();
  const { auth } = getSupabase();
  await auth.stopAutoRefresh();
  const { data } = await auth.getSession();
  if (data.session && (await keep(data.session))) await dropSession();
  else await endSession('global');
  await auth.startAutoRefresh();
}
