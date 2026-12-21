'use client';

import { Moon, Sun1 } from 'iconsax-react';
import { useTheme } from 'next-themes';
import { Icon } from '~/components/icon';

/** Light / dark switch. Both icons render and CSS shows the right one, so server and client HTML match. */
export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  return (
    <button
      type="button"
      aria-label="Passer en thème clair ou sombre"
      onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
      className="grid size-8 place-items-center rounded-lg text-muted-foreground transition-colors duration-150 ease-out-quint hover:bg-card hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
    >
      <Icon as={Moon} variant="Linear" size={16} className="dark:hidden" />
      <Icon as={Sun1} variant="Linear" size={16} className="hidden dark:block" />
    </button>
  );
}
