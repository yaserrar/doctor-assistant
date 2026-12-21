'use client';

import { ThemeProvider } from 'next-themes';
import { Toaster } from '~/components/ui/sonner';

/** Client-side providers, outermost first: theme → toasts. */
export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      {children}
      <Toaster position="bottom-right" />
    </ThemeProvider>
  );
}
