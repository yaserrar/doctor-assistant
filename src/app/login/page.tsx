import type { Metadata } from 'next';
import { Logo } from '~/components/backoffice/logo';
import { Stamp } from '~/components/backoffice/stamp';
import { LoginForm } from './login-form';

export const metadata: Metadata = { title: 'Connexion' };

export default async function LoginPage({ searchParams }: PageProps<'/login'>) {
  const { next } = await searchParams;

  return (
    <main id="main" className="grid min-h-dvh lg:grid-cols-[minmax(440px,1fr)_1.15fr]">
      <div className="flex flex-col px-6 py-8 sm:px-12">
        <Logo />
        <div className="mx-auto flex w-full max-w-[360px] flex-1 flex-col justify-center gap-8 py-16">
          <div className="flex flex-col gap-2">
            <h1 className="text-[28px] leading-tight font-normal">Ordonnances du cabinet</h1>
            <p className="text-[15px] text-subtle-foreground">
              Bilans reçus sur WhatsApp, ordonnances autorisées et leur envoi aux patients
            </p>
          </div>
          <LoginForm next={typeof next === 'string' ? next : undefined} />
        </div>
        <p className="text-xs text-muted-foreground">Accès réservé au médecin et au secrétariat</p>
      </div>

      {/* Illustration only: an invented prescription sheet, no patient data before signing in */}
      <div aria-hidden="true" className="hidden items-center justify-center border-l bg-muted/60 px-16 lg:flex">
        <div className="relative w-full max-w-[420px] -rotate-[1.5deg] rounded-sm border bg-white p-10 text-[#1c1c1c] shadow-[0_2px_4px_rgba(0,0,0,0.04),0_24px_48px_-24px_rgba(0,0,0,0.25)]">
          <div className="flex items-start justify-between border-b border-black/10 pb-5">
            <div className="flex flex-col gap-1">
              <span className="text-[15px] font-medium">Cabinet médical</span>
              <span className="text-[12px] text-black/50">Médecine générale</span>
            </div>
            <span className="font-mono text-[11px] text-black/45">21/12/2026</span>
          </div>
          <div className="flex flex-col gap-3 py-7">
            {[86, 64, 92, 48].map((w, i) => (
              <span key={i} className="h-2 rounded-full bg-black/[0.07]" style={{ width: `${w}%` }} />
            ))}
          </div>
          <div className="flex items-end justify-between pt-6">
            <Stamp tone="ink" className="h-8 rotate-[-4deg] px-2.5 text-[13px] [--brand:#1f4fa0]">
              Autorisée · P01
            </Stamp>
            <svg viewBox="0 0 120 40" className="h-10 w-32" aria-hidden="true">
              <path
                d="M4 30c10-18 18-22 22-12s-2 16 6 8 14-20 20-10-4 14 6 10 18-14 26-12 10 8 30 4"
                fill="none"
                stroke="#1f4fa0"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            </svg>
          </div>
        </div>
      </div>
    </main>
  );
}
