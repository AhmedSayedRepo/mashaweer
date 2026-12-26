import { createServerClient } from '@supabase/ssr';
import { createClient } from '@supabase/supabase-js';
import type { Database } from '@mashaweer/shared';
import { cookies } from 'next/headers';
import { cache } from 'react';
import { supabaseFetch } from './log';

export function supabaseEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error('NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY are not set');
  return { url, key };
}

/** Supabase client for Server Components and Server Functions, acting as the signed-in admin. */
export async function getSupabase() {
  const cookieStore = await cookies();
  const { url, key } = supabaseEnv();
  return createServerClient<Database>(url, key, {
    global: { fetch: supabaseFetch },
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (toSet) => {
        try {
          toSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Called from a Server Component: the proxy refreshes the session instead.
        }
      },
    },
  });
}

/**
 * The signed-in user and whether they are an admin. `needsCode`: an admin account with two-step
 * sign-in that has only given the password; the database refuses everything until the code is given.
 */
export const requireAdmin = cache(async () => {
  const supabase = await getSupabase();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { supabase, user: null, isAdmin: false, needsCode: false } as const;
  const [{ data: profile }, { data: allowed }] = await Promise.all([
    supabase.from('profiles').select('role').eq('id', auth.user.id).maybeSingle(),
    supabase.rpc('is_admin'),
  ]);
  const hasRole = profile?.role === 'admin';
  return { supabase, user: auth.user, isAdmin: hasRole && allowed === true, needsCode: hasRole && allowed === false } as const;
});

/** How long the emailed link is enough to choose a new password. */
const LINK_MS = 60 * 60_000;

/**
 * True when this session began with the emailed link, a short while ago. The session itself says how it
 * began. One that began with the password has to give it again before changing it.
 */
export async function cameByLink(supabase: Awaited<ReturnType<typeof getSupabase>>): Promise<boolean> {
  const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  const methods = (data?.currentAuthenticationMethods ?? []) as unknown as { method?: string; timestamp?: number }[];
  // The second step is not how it began.
  const began = methods.filter((m) => !/totp|mfa/.test(m.method ?? ''));
  return began.length > 0 && began.every((m) => !!m.method && m.method !== 'password' && Date.now() - (m.timestamp ?? 0) * 1000 < LINK_MS);
}

/** Asks Supabase whether this is the account's password, apart from the session in this browser. */
export async function tryPassword(email: string, password: string): Promise<'right' | 'wrong' | 'too_many'> {
  const { url, key } = supabaseEnv();
  const { auth } = createClient<Database>(url, key, {
    global: { fetch: supabaseFetch },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { error } = await auth.signInWithPassword({ email, password });
  if (error) return error.status === 429 ? 'too_many' : 'wrong';
  await auth.signOut({ scope: 'local' });
  return 'right';
}
