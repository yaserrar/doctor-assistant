import { cn } from '~/lib/utils';

/** Wordmark plus a flat mark: a prescription sheet with its folded corner and the doctor's signature line. */
export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn('flex items-center gap-2.5 text-foreground', className)}>
      <svg viewBox="0 0 20 20" className="size-5" aria-hidden="true">
        <path d="M4 2.5h8.5L16 6v11.5H4z" fill="currentColor" opacity="0.14" />
        <path d="M4 2.5h8.5L16 6v11.5H4z" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
        <path d="M12.5 2.5V6H16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
        <path
          d="M6.5 13.5c1.2-1.6 2.2-1.6 2.6 0s1.6 1.4 2.6-.2"
          fill="none"
          stroke="var(--brand)"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </svg>
      <span className="text-[16px] leading-none font-medium">Ordonnances</span>
    </span>
  );
}
