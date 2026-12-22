'use client';

import { BarChart3, Bike, CalendarCheck, Map as MapIcon, Package, Store, Wallet } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const ITEMS = [
  { href: '/', label: 'النهارده', Icon: CalendarCheck },
  { href: '/map', label: 'الخريطة', Icon: MapIcon },
  { href: '/orders', label: 'الأوردرات', Icon: Package },
  { href: '/shops', label: 'المحلات', Icon: Store },
  { href: '/couriers', label: 'الطيارين', Icon: Bike },
  { href: '/payments', label: 'المدفوعات', Icon: Wallet },
  { href: '/reports', label: 'التقارير', Icon: BarChart3 },
] as const;

export function Nav({ counts }: { counts: Record<string, number> }) {
  const path = usePathname();
  return (
    <nav aria-label="الأقسام" className="rail-nav">
      <ul>
        {ITEMS.map(({ href, label, Icon }) => {
          const current = href === '/' ? path === '/' : path.startsWith(href);
          const count = counts[href] ?? 0;
          return (
            <li key={href}>
              <Link href={href} aria-current={current ? 'page' : undefined}>
                <Icon aria-hidden="true" size={18} strokeWidth={2} />
                <span>{label}</span>
                {count > 0 && (
                  <span className="nav-count" aria-label={`${count} محتاجين تتصرف`}>
                    {count}
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
