import { LogoutCurve } from 'iconsax-react';
import { Logo } from '~/components/backoffice/logo';
import { Nav } from '~/components/backoffice/nav';
import { Icon } from '~/components/icon';
import { ThemeSwitch } from '~/components/layout/theme-switch';
import { ThemeToggle } from '~/components/layout/theme-toggle';
import { countAttention, getWhatsAppNumber } from '~/server/backoffice/queries';
import { getSettings } from '~/server/cabinet/patients';
import { prisma } from '~/server/config/prisma';
import { logout } from '../login/actions';

// Every page reads live data from the database: render on each request, never at build time
export const dynamic = 'force-dynamic';

export default async function BackofficeLayout({ children }: LayoutProps<'/'>) {
  const [attention, patients, settings, number] = await Promise.all([
    countAttention(),
    prisma.patient.count({ where: { archivedAt: null } }),
    getSettings(),
    getWhatsAppNumber(),
  ]);
  const counts = { attention, patients };

  return (
    <div className="flex min-h-dvh">
      <aside className="sticky top-0 hidden h-dvh w-[248px] shrink-0 flex-col border-r bg-muted/50 px-3 py-5 md:flex">
        <div className="flex flex-col gap-1 px-2.5">
          <Logo />
          <span className="truncate pl-[30px] text-xs text-muted-foreground">{settings?.cabinetName ?? 'Cabinet'}</span>
        </div>
        <div className="mt-8">
          <Nav counts={counts} />
        </div>
        <div className="mt-auto flex flex-col gap-4">
          <div className="flex flex-col gap-1.5 rounded-lg border bg-card px-3 py-2.5">
            <span className="text-[13px] text-foreground">Numéro WhatsApp du cabinet</span>
            <span className="tabular font-mono text-xs text-muted-foreground">
              {number.display ?? (number.id ? `ID ${number.id}` : 'non configuré')}
            </span>
          </div>
          <div className="flex flex-col gap-2 px-1">
            <span className="text-xs text-muted-foreground">Apparence</span>
            <ThemeSwitch />
          </div>
          <form action={logout} className="border-t pt-3">
            <button
              type="submit"
              className="flex h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-[14px] text-danger transition-colors duration-150 ease-out-quint hover:bg-danger-soft focus-visible:ring-3 focus-visible:ring-danger/30 focus-visible:outline-none"
            >
              <Icon as={LogoutCurve} variant="Linear" size={18} />
              Se déconnecter
            </button>
          </form>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Small screens: the logo and the sections as a scrollable row */}
        <div className="flex flex-col gap-3 border-b px-4 pt-4 pb-3 md:hidden">
          <div className="flex items-center justify-between">
            <Logo />
            <ThemeToggle />
          </div>
          <div className="-mx-4 [scrollbar-width:none] overflow-x-auto px-4">
            <Nav counts={counts} layout="row" />
          </div>
        </div>
        <main id="main" className="mx-auto w-full max-w-[1440px] flex-1 px-6 py-8 lg:px-10 lg:py-10">
          {children}
        </main>
      </div>
    </div>
  );
}
