'use client';

import { Moon, Sun1 } from 'iconsax-react';
import { Icon } from '~/components/icon';
import { useTheme } from 'next-themes';
import { Button } from '~/components/ui/button';

/** Light / dark switch. Both labels render and CSS shows the right one, so server and client HTML match. */
export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label="Toggle light or dark theme"
      onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
    >
      <Icon as={Moon} className="size-5 dark:hidden" />
      <Icon as={Sun1} className="hidden size-5 dark:block" />
    </Button>
  );
}
