import { cn } from '~/lib/utils';

const tones = {
  ink: 'border-brand/35 bg-brand-soft text-brand',
  muted: 'border-border bg-muted text-subtle-foreground',
  danger: 'border-danger/30 bg-danger-soft text-danger',
};

/**
 * The practice's rubber stamp: mono text in an inked outline. Used for patient ids and for "Autorisée" on a
 * prescription the doctor released, nowhere else.
 */
export function Stamp({
  children,
  tone = 'muted',
  className,
}: {
  children: React.ReactNode;
  tone?: keyof typeof tones;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex h-6 shrink-0 items-center rounded-[5px] border px-1.5 font-mono text-[12px] leading-none',
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
