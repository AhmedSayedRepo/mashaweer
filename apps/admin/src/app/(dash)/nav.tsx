'use client';

import { BarChart3, Bike, ScrollText, ShieldCheck, LayoutDashboard, Map as MapIcon, LifeBuoy, Package, Settings, Store, Wallet, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

type Item = { href: string; label: string; short?: string; Icon: LucideIcon; /** Left out of the phone bar, which is full. */ railOnly?: boolean };

/** The sections, grouped the way the work goes: run the day, look after the network, then the money. */
const GROUPS: { title: string; items: Item[] }[] = [
  {
    title: 'التشغيل',
    items: [
      { href: '/', label: 'الرئيسية', Icon: LayoutDashboard },
      { href: '/map', label: 'الخريطة', Icon: MapIcon },
      { href: '/orders', label: 'الأوردرات', Icon: Package },
      { href: '/support', label: 'الشكاوى والدعم', Icon: LifeBuoy, railOnly: true },
      { href: '/logs', label: 'السجل', Icon: ScrollText },
      { href: '/security', label: 'الأمان', Icon: ShieldCheck, railOnly: true },
      { href: '/settings', label: 'الإعدادات', Icon: Settings, railOnly: true },
    ],
  },
  {
    title: 'الشبكة',
    items: [
      { href: '/shops', label: 'المحلات', Icon: Store },
      { href: '/couriers', label: 'الطيارين', Icon: Bike },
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
  const { href, label, Icon } = item;
  return (
    <Link href={href} aria-current={current ? 'page' : undefined}>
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

/** The side rail on wide screens. */
export function Nav({ counts }: { counts: Record<string, number> }) {
  const isCurrent = useCurrent();
  return (
    <nav aria-label="الأقسام" className="rail-nav">
      {GROUPS.map((g) => (
        <div key={g.title} className="nav-group">
          <p className="nav-group-title">{g.title}</p>
          <ul>
            {g.items.map((item) => (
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

/** The bar along the bottom on phones: every section as an icon with a short label. */
export function TabBar({ counts }: { counts: Record<string, number> }) {
  const isCurrent = useCurrent();
  const items = GROUPS.flatMap((g) => g.items).filter((i) => !i.railOnly);
  return (
    <nav aria-label="الأقسام" className="tab-bar">
      <ul>
        {items.map((item) => {
          const { href, label, Icon } = item;
          const count = counts[href] ?? 0;
          return (
            <li key={href}>
              <Link href={href} aria-current={isCurrent(href) ? 'page' : undefined}>
                <span className="tab-icon">
                  <Icon aria-hidden="true" size={20} strokeWidth={2} />
                  {count > 0 && <span className="tab-dot" aria-label={`${count} محتاجين تتصرف`} />}
                </span>
                <span>{label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
