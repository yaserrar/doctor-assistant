'use client';

import { Monitor, Moon, Sun1, type Icon as IconsaxIcon } from 'iconsax-react';
import { useTheme } from 'next-themes';
import { useSyncExternalStore } from 'react';
import { Icon } from '~/components/icon';
import { cn } from '~/lib/utils';

const options: { value: 'light' | 'dark' | 'system'; label: string; icon: IconsaxIcon }[] = [
  { value: 'light', label: 'Clair', icon: Sun1 },
  { value: 'dark', label: 'Sombre', icon: Moon },
  { value: 'system', label: 'Auto', icon: Monitor },
];

// The chosen theme is only known in the browser: render neutral on the server, the selection once mounted
const subscribe = () => () => {};
const useMounted = () =>
  useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );

/** Appearance: light, dark, or follow the system. A labelled segmented control, so nobody has to guess. */
export function ThemeSwitch() {
  const { theme, setTheme } = useTheme();
  const mounted = useMounted();

  return (
    <div
      role="radiogroup"
      aria-label="Apparence"
      className="grid grid-cols-3 gap-0.5 rounded-lg bg-foreground/[0.05] p-0.5"
    >
      {options.map((option) => {
        const selected = mounted && theme === option.value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => setTheme(option.value)}
            className={cn(
              'flex h-7 items-center justify-center gap-1.5 rounded-md text-xs transition-colors duration-150 ease-out-quint focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none',
              selected
                ? 'bg-card text-foreground shadow-[0_1px_2px_rgba(0,0,0,0.06)] ring-1 ring-border'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <Icon as={option.icon} variant="Linear" size={14} />
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
