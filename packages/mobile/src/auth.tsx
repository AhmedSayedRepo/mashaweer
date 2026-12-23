import type { Session } from '@supabase/supabase-js';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { logEvent, logStep } from './log';
import { forgetPushToken } from './push-token';
import { getSupabase } from './supabase';

type AuthState = { session: Session | null; loading: boolean };
const AuthContext = createContext<AuthState>({ session: null, loading: true });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ session: null, loading: true });

  useEffect(() => {
    const supabase = getSupabase();
    supabase.auth.getSession().then(({ data }) => setState({ session: data.session, loading: false }));
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') logEvent('info', 'auth.signed_out');
      else logStep(`auth ${event}`);
      setState({ session, loading: false });
    });
    return () => data.subscription.unsubscribe();
  }, []);

  return <AuthContext.Provider value={state}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  return useContext(AuthContext);
}

export async function signOut() {
  await forgetPushToken();
  return getSupabase().auth.signOut();
}

/** Signs out this phone only. Works without a network too, so a person can always get back to the sign-in page. */
export async function signOutHere() {
  await forgetPushToken();
  return getSupabase().auth.signOut({ scope: 'local' });
}
