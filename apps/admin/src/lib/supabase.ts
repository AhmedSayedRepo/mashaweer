import { createServerClient } from '@supabase/ssr';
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

/** Returns the signed-in user if they are an admin, otherwise null. */
export const requireAdmin = cache(async () => {
  const supabase = await getSupabase();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { supabase, user: null, isAdmin: false } as const;
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', auth.user.id).maybeSingle();
  return { supabase, user: auth.user, isAdmin: profile?.role === 'admin' } as const;
});
