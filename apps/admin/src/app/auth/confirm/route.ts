import { redirect } from 'next/navigation';
import type { NextRequest } from 'next/server';
import { getSupabase } from '@/lib/supabase';

/** Where the emailed link lands. Its code works once, and only in the browser that asked for the email. */
export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get('code');
  if (code) {
    const supabase = await getSupabase();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) redirect('/password');
  }
  redirect('/forgot?expired=1');
}
