import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { NextRequest } from 'next/server';
import { TOUCH_COOKIE, touchValue } from '@/lib/last-touch';
import { getSupabase } from '@/lib/supabase';

/** Where the emailed link lands. Its code works once, and only in the browser that asked for the email. */
export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get('code');
  if (code) {
    const supabase = await getSupabase();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      // Opening the link is using the dashboard.
      if (data.user) (await cookies()).set(TOUCH_COOKIE, touchValue(data.user.id, Date.now()), { path: '/', maxAge: 31_536_000, sameSite: 'lax' });
      redirect('/password');
    }
  }
  redirect('/forgot?expired=1');
}
