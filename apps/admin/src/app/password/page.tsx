import { autoLogoutSetting } from '@mashaweer/shared';
import Link from 'next/link';
import { AutoLogout } from '@/components/auto-logout';
import { cameByLink, getSupabase } from '@/lib/supabase';
import { PasswordForm } from './form';

/** Opened from the emailed link, or from the security page. The proxy sends signed-out visitors to /login. */
export default async function PasswordPage() {
  const supabase = await getSupabase();
  const [{ data: auth }, { data }, byLink, autoLogout] = await Promise.all([
    supabase.auth.getUser(),
    supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
    cameByLink(supabase),
    supabase.from('app_settings').select('value').eq('key', 'auto_logout').maybeSingle(),
  ]);
  return (
    <main className="center-screen">
      {auth.user && <AutoLogout setting={autoLogoutSetting(autoLogout.data?.value)} userId={auth.user.id} signedInAt={Date.parse(auth.user.last_sign_in_at ?? '') || 0} />}
      <div className="sign-plaque sign-plaque-lg">
        <span className="sign-word">مشاوير</span>
      </div>
      <PasswordForm needsCode={data?.nextLevel === 'aal2' && data.currentLevel !== 'aal2'} needsCurrent={!byLink} />
      <Link href="/">من غير تغيير</Link>
    </main>
  );
}
