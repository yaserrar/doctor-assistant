'use client';

import { DocumentText, People, Setting2, type Icon as IconsaxIcon } from 'iconsax-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Icon } from '~/components/icon';
import { cn } from '~/lib/utils';

type Counts = { attention: number; patients: number };

const items: { href: string; label: string; icon: IconsaxIcon; count?: keyof Counts }[] = [
  { href: '/', label: 'Bilans et envois', icon: DocumentText, count: 'attention' },
  { href: '/patients', label: 'Patients', icon: People, count: 'patients' },
  { href: '/reglages', label: 'Réglages', icon: Setting2 },
];

export function Nav({
  counts,
  layout = 'column',
}: {
  /** attention: messages to check (last 7 days); patients: active patients */
  counts: Counts;
  /** column: the sidebar; row: the top bar on small screens */
  layout?: 'column' | 'row';
}) {
  const pathname = usePathname();
  return (
    <nav aria-label="Navigation" className={cn('flex gap-0.5', layout === 'column' ? 'flex-col' : 'flex-row')}>
      {items.map((item) => {
        const active = item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
        const count = item.count ? counts[item.count] : null;
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'flex h-9 shrink-0 items-center gap-2.5 rounded-lg px-2.5 text-[14px] whitespace-nowrap transition-colors duration-150 ease-out-quint outline-none focus-visible:ring-3 focus-visible:ring-ring/40',
              active
                ? 'bg-card text-foreground shadow-[0_1px_2px_rgba(0,0,0,0.05)] ring-1 ring-border'
                : 'text-subtle-foreground hover:bg-card/60 hover:text-foreground',
            )}
          >
            <Icon
              as={item.icon}
              variant="Linear"
              size={18}
              className={cn('shrink-0', active ? 'text-foreground' : 'text-muted-foreground')}
            />
            <span className="flex-1">{item.label}</span>
            {count ? (
              <span
                className={cn(
                  'tabular font-mono text-xs',
                  item.count === 'attention' ? 'text-warning' : 'text-muted-foreground',
                )}
                title={item.count === 'attention' ? 'À vérifier, 7 derniers jours' : undefined}
              >
                {count}
              </span>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}
