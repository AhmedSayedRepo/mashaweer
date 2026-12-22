import Link from 'next/link';
import { getSupabase } from '@/lib/supabase';
import { PasswordForm } from './form';

/** Opened from the emailed link, or from the security page. The proxy sends signed-out visitors to /login. */
export default async function PasswordPage() {
  const supabase = await getSupabase();
  const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  return (
    <main className="center-screen">
      <div className="sign-plaque sign-plaque-lg">
        <span className="sign-word">مشاوير</span>
      </div>
      <PasswordForm needsCode={data?.nextLevel === 'aal2' && data.currentLevel !== 'aal2'} />
      <Link href="/">من غير تغيير</Link>
    </main>
  );
}
