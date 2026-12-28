import { LogOut, Signpost } from 'lucide-react';
import { requireAdmin } from '@/lib/supabase';
import { getNetwork } from '@/lib/data';
import { autoLogoutSetting, isStaleOrder, subscriptionState } from '@mashaweer/shared';
import { hasLostCourier } from '@/components/orders';
import { AutoLogout } from '@/components/auto-logout';
import { AutoRefresh } from '@/components/auto-refresh';
import { BrowserErrors } from '@/components/error-report';
import { signOut } from '../actions';
import { CodeScreen } from './security/forms';
import { FoldButton, Nav, TabBar } from './nav';

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { supabase, user, isAdmin, needsCode } = await requireAdmin();
  if (needsCode) return <CodeScreen />;
  if (!user || !isAdmin) {
    return (
      <main className="center-screen">
        <div className="sign-plaque sign-plaque-lg">
          <span className="sign-word">مشاوير</span>
        </div>
        <h1>الحساب ده مش أدمن</h1>
        <p className="muted">
          اتدخل بـ <bdi dir="ltr">{user?.email}</bdi>. لو المفروض يبقى أدمن، اطلب تفعيله من صاحب المشروع.
        </p>
        <form action={signOut}>
          <button className="btn btn-quiet">خروج</button>
        </form>
      </main>
    );
  }

  const [net, superAdmin, autoLogout] = await Promise.all([
    getNetwork(),
    supabase.rpc('is_super_admin'),
    supabase.from('app_settings').select('value').eq('key', 'auto_logout').maybeSingle(),
  ]);
  const isSuper = superAdmin.data === true;
  const pendingShops = net.shops.filter((s) => s.status === 'pending').length;
  const pendingCouriers = net.couriers.filter((c) => c.status === 'pending').length;
  const subsDue = net.shops.filter(
    (s) => s.status === 'active' && subscriptionState(net.latestSub.get(s.id) ?? null, net.today).kind !== 'active',
  ).length;
  const unpaid = net.couriers.filter((c) => c.status === 'approved' && !net.paidToday.has(c.id)).length;
  // eslint-disable-next-line react-hooks/purity
  const now = Date.now();
  const stale = net.orders.filter((o) => isStaleOrder(o.status, o.requested_at, now)).length;
  const lost = net.orders.filter((o) => hasLostCourier(o, now)).length;

  const counts = {
    '/': pendingShops + pendingCouriers + subsDue + unpaid + stale + lost + net.unregistered.length + net.signups.length + net.logins.length,
    '/support': net.openTickets,
    '/orders': stale + lost,
    '/shops': pendingShops + subsDue,
    '/couriers': pendingCouriers,
    '/payments': unpaid,
  };

  const account = (
    <div className="rail-account">
      <bdi dir="ltr" className="rail-email" title={user.email}>
        {user.email}
      </bdi>
      <form action={signOut}>
        <button className="rail-logout">
          <LogOut aria-hidden="true" size={16} />
          <span>خروج</span>
        </button>
      </form>
    </div>
  );

  return (
    <div className="shell">
      <BrowserErrors />
      <AutoRefresh />
      <AutoLogout setting={autoLogoutSetting(autoLogout.data?.value)} userId={user.id} signedInAt={Date.parse(user.last_sign_in_at ?? '') || 0} />
      <aside className="rail">
        <div className="rail-brand">
          <span className="rail-mark" aria-hidden="true">
            <Signpost size={26} />
          </span>
          <span className="rail-name">
            <span className="rail-word">مشاوير</span>
            <span className="rail-sub">لوحة الإدارة</span>
          </span>
          <FoldButton />
        </div>
        <Nav counts={counts} isSuper={isSuper} />
        {account}
      </aside>
      <div className="stage">
        {/* With the menu folded, the name stays on top of the page. */}
        <header className="top-bar">
          <span className="rail-word">مشاوير</span>
          <span className="rail-sub">لوحة الإدارة</span>
          <bdi dir="ltr" className="top-email">
            {user.email}
          </bdi>
        </header>
        <main className="content">{children}</main>
      </div>
      <TabBar counts={counts} account={account} isSuper={isSuper} />
    </div>
  );
}
