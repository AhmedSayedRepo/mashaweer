'use client';

import { BarChart3, Bike, ChevronsRight, Globe, ScrollText, ShieldCheck, UserCog, LayoutDashboard, Map as MapIcon, LifeBuoy, Menu, Package, Settings, Store, Wallet, type LucideIcon } from 'lucide-react';
import { SITE_URL } from '@mashaweer/shared';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState, useSyncExternalStore, type ReactNode } from 'react';

type Item = {
  href: string;
  label: string;
  Icon: LucideIcon;
  /** Outside the dashboard: opens in its own tab. */
  external?: true;
  /** Shown to the super admin only; the database refuses everyone else anyway. */
  superOnly?: true;
};

/** The sections, grouped the way the work goes: run the day, look after the network, then the money. */
const GROUPS: { title: string; items: Item[] }[] = [
  {
    title: 'التشغيل',
    items: [
      { href: '/', label: 'الرئيسية', Icon: LayoutDashboard },
      { href: '/map', label: 'الخريطة', Icon: MapIcon },
      { href: '/orders', label: 'الأوردرات', Icon: Package },
      { href: '/support', label: 'الشكاوى والدعم', Icon: LifeBuoy },
      { href: '/logs', label: 'السجل', Icon: ScrollText },
      { href: '/security', label: 'الأمان', Icon: ShieldCheck },
      { href: '/admins', label: 'الأدمنز', Icon: UserCog, superOnly: true },
      { href: '/settings', label: 'الإعدادات', Icon: Settings },
    ],
  },
  {
    title: 'الشبكة',
    items: [
      { href: '/shops', label: 'المحلات', Icon: Store },
      { href: '/couriers', label: 'الطيارين', Icon: Bike },
      { href: SITE_URL, label: 'صفحة الموقع', Icon: Globe, external: true },
    ],
  },
  {
    title: 'الفلوس',
    items: [
      { href: '/payments', label: 'المدفوعات', Icon: Wallet },
      { href: '/reports', label: 'التقارير', Icon: BarChart3 },
    ],
  },
];

function useCurrent() {
  const path = usePathname();
  return (href: string) => (href === '/' ? path === '/' : path.startsWith(href));
}

function NavLink({ item, count, current }: { item: Item; count: number; current: boolean }) {
  const { href, label, Icon, external } = item;
  if (external)
    return (
      <a href={href} target="_blank" rel="noreferrer" title={label}>
        <Icon aria-hidden="true" size={18} strokeWidth={2} />
        <span>{label}</span>
      </a>
    );
  return (
    <Link href={href} aria-current={current ? 'page' : undefined} title={label}>
      <Icon aria-hidden="true" size={18} strokeWidth={2} />
      <span>{label}</span>
      {count > 0 && (
        <span className="nav-count" aria-label={`${count} محتاجين تتصرف`}>
          {count}
        </span>
      )}
    </Link>
  );
}

/**
 * The side menu folds into a strip on a computer. The pick is kept in this browser, and layout.tsx
 * puts it on the page before the first paint.
 */
export function FoldButton() {
  const closed = useSyncExternalStore(watchRail, () => document.documentElement.dataset.rail === 'closed', () => false);
  function fold() {
    const next = closed ? 'open' : 'closed';
    document.documentElement.dataset.rail = next;
    try {
      localStorage.setItem('mashaweer-admin-rail', next);
    } catch {
      // Not kept: the menu opens as usual next time.
    }
    // The maps measure themselves again once the page has its new width.
    setTimeout(() => window.dispatchEvent(new Event('resize')), 200);
  }
  return (
    <button type="button" className="rail-fold" aria-label={closed ? 'افتح القايمة' : 'اقفل القايمة'} aria-expanded={!closed} onClick={fold}>
      <ChevronsRight aria-hidden="true" size={18} />
    </button>
  );
}

function watchRail(changed: () => void) {
  const seen = new MutationObserver(changed);
  seen.observe(document.documentElement, { attributes: true, attributeFilter: ['data-rail'] });
  return () => seen.disconnect();
}

/** The side rail on wide screens. */
export function Nav({ counts, isSuper }: { counts: Record<string, number>; isSuper: boolean }) {
  const isCurrent = useCurrent();
  return (
    <nav aria-label="الأقسام" className="rail-nav">
      {GROUPS.map((g) => (
        <div key={g.title} className="nav-group">
          <p className="nav-group-title">{g.title}</p>
          <ul>
            {g.items.filter((item) => isSuper || !item.superOnly).map((item) => (
              <li key={item.href}>
                <NavLink item={item} count={counts[item.href] ?? 0} current={isCurrent(item.href)} />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

/** On phones four sections sit in the bar and the rest open from «المزيد». */
const BAR = ['/', '/orders', '/shops', '/couriers'];

export function TabBar({ counts, account, isSuper }: { counts: Record<string, number>; account: ReactNode; isSuper: boolean }) {
  const isCurrent = useCurrent();
  const path = usePathname();
  // Remembers the page it was opened on, so going anywhere closes it.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === path;
  const items = GROUPS.flatMap((g) => g.items).filter((i) => isSuper || !i.superOnly);
  const bar = BAR.map((href) => items.find((i) => i.href === href)!);
  const rest = items.filter((i) => !BAR.includes(i.href));
  const restCount = rest.reduce((n, i) => n + (counts[i.href] ?? 0), 0);
  return (
    <>
      {open && (
        <div className="more-sheet" id="more-sheet" role="dialog" aria-label="باقي الأقسام">
          <button type="button" className="more-scrim" aria-label="اقفل" onClick={() => setOpenOn(null)} />
          <nav className="more-panel" aria-label="باقي الأقسام">
            <ul>
              {rest.map((item) => (
                <li key={item.href}>
                  <NavLink item={item} count={counts[item.href] ?? 0} current={isCurrent(item.href)} />
                </li>
              ))}
            </ul>
            {account}
          </nav>
        </div>
      )}
      <nav aria-label="الأقسام" className="tab-bar">
        <ul>
          {bar.map(({ href, label, Icon }) => (
            <li key={href}>
              <Link href={href} aria-current={!open && isCurrent(href) ? 'page' : undefined} onClick={() => setOpenOn(null)}>
                <TabIcon Icon={Icon} count={counts[href] ?? 0} />
                <span>{label}</span>
              </Link>
            </li>
          ))}
          <li>
            <button
              type="button"
              aria-expanded={open}
              aria-controls="more-sheet"
              aria-current={open || rest.some((i) => isCurrent(i.href)) ? 'page' : undefined}
              onClick={() => setOpenOn(open ? null : path)}
            >
              <TabIcon Icon={Menu} count={restCount} />
              <span>المزيد</span>
            </button>
          </li>
        </ul>
      </nav>
    </>
  );
}

function TabIcon({ Icon, count }: { Icon: LucideIcon; count: number }) {
  return (
    <span className="tab-icon">
      <Icon aria-hidden="true" size={24} strokeWidth={2} />
      {count > 0 && <span className="tab-dot" aria-label={`${count} محتاجين تتصرف`} />}
    </span>
  );
}
