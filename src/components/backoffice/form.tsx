import { cn } from '~/lib/utils';

export const inputClass =
  'h-10 w-full rounded-lg border border-input bg-card px-3 text-[15px] transition-colors duration-150 ease-out-quint outline-none placeholder:text-muted-foreground focus-visible:border-brand focus-visible:ring-3 focus-visible:ring-ring/40 aria-invalid:border-danger disabled:bg-muted disabled:text-subtle-foreground';

export const primaryButton =
  'inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-brand px-4 text-[14px] font-medium text-brand-foreground transition-[background-color,transform] duration-150 ease-out-quint hover:bg-brand/90 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none active:scale-[0.98] disabled:opacity-60';

export const secondaryButton =
  'inline-flex h-10 items-center justify-center gap-2 rounded-lg border bg-card px-4 text-[14px] transition-colors duration-150 ease-out-quint hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none disabled:opacity-60';

export function Field({
  label,
  hint,
  error,
  children,
  className,
}: {
  label: string;
  hint?: React.ReactNode;
  error?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <label className={cn('flex flex-col gap-2', className)}>
      <span className="text-sm text-subtle-foreground">{label}</span>
      {children}
      {error ? (
        <span role="alert" className="text-[13px] text-danger">
          {error}
        </span>
      ) : hint ? (
        <span className="text-[13px] text-muted-foreground">{hint}</span>
      ) : null}
    </label>
  );
}

export function FormMessage({ state }: { state: { ok: boolean; message: string | null } }) {
  if (!state.message) return null;
  return (
    <p role="status" aria-live="polite" className={cn('text-sm', state.ok ? 'text-success' : 'text-danger')}>
      {state.message}
    </p>
  );
}
