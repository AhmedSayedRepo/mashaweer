import { AUTO_LOGOUT_MIN_IDLE, autoLogoutSetting, cairoShift, idleTooLong, type Database } from '@mashaweer/shared';
import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { lastTouch, TOUCH_COOKIE } from './lib/last-touch';

// Refreshes the Supabase session cookie on every page request and sends signed-out visitors to /login.
// A browser left alone longer than the settings allow is signed out here, before any page, action or file.
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const supabase = createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (toSet) => {
          toSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          toSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    },
  );

  const { data } = await supabase.auth.getUser();
  const path = request.nextUrl.pathname;
  const onLogin = path.startsWith('/login');
  const forAnyone = path === '/forgot' || path === '/auth/confirm';

  const user = data.user;
  if (user && !forAnyone && (await leftAlone(user))) {
    const session = request.cookies.getAll().map((c) => c.name).filter((name) => /^sb-.+-auth-token(\.\d+)?$/.test(name));
    await supabase.auth.signOut({ scope: 'local' });
    // Also when the server did not hear it.
    for (const name of session) request.cookies.delete(name);
    // An action runs signed out and answers for itself; it can't follow a redirect meant for a page.
    const left = onLogin || request.method === 'POST' ? NextResponse.next({ request }) : NextResponse.redirect(new URL('/login', request.url));
    for (const name of session) left.cookies.delete(name);
    return left;
  }

  /** The same rule as components/auto-logout.tsx, by Cairo's clock. With no answer about the setting the page can't load either. */
  async function leftAlone({ id, last_sign_in_at }: { id: string; last_sign_in_at?: string }) {
    const now = Date.now();
    // Signing in is a touch too.
    const last = Math.max(lastTouch(request.cookies.get(TOUCH_COOKIE)?.value, id), Date.parse(last_sign_in_at ?? '') || 0);
    if (now - last < AUTO_LOGOUT_MIN_IDLE * 60_000) return false;
    const { data: saved } = await supabase.from('app_settings').select('value').eq('key', 'auto_logout').maybeSingle();
    const setting = autoLogoutSetting(saved?.value);
    const shift = cairoShift(now);
    return !!setting?.admin && idleTooLong(setting, last + shift, now + shift);
  }

  if (!data.user && !onLogin && !forAnyone) return NextResponse.redirect(new URL('/login', request.url));
  if (data.user && onLogin) return NextResponse.redirect(new URL('/', request.url));
  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|webp)$).*)'],
};
