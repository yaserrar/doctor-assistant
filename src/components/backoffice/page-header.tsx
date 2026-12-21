export function PageHeader({
  title,
  meta,
  children,
}: {
  title: React.ReactNode;
  meta?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4 pb-8">
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl leading-tight font-normal">{title}</h1>
        {meta && <p className="text-sm text-subtle-foreground">{meta}</p>}
      </div>
      {children}
    </header>
  );
}

/** A figure card: label, one big number, and what it compares to. Nothing else. */
export function Figure({ label, value, note }: { label: string; value: React.ReactNode; note?: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-3 rounded-xl border bg-card p-4 sm:p-5">
      <span className="text-sm text-subtle-foreground">{label}</span>
      <span className="tabular text-2xl leading-none font-medium sm:text-[28px]">{value}</span>
      {note && <span className="text-xs text-muted-foreground">{note}</span>}
    </div>
  );
}

export function Panel({
  title,
  meta,
  children,
  className,
}: {
  title: string;
  meta?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`rounded-xl border bg-card ${className ?? ''}`}>
      <div className="flex h-14 items-center justify-between gap-4 border-b px-5">
        <h2 className="text-[15px] font-medium">{title}</h2>
        {meta && <span className="text-xs text-muted-foreground">{meta}</span>}
      </div>
      {children}
    </section>
  );
}

export function EmptyState({ children }: { children: React.ReactNode }) {
  return <p className="px-5 py-12 text-center text-sm text-muted-foreground">{children}</p>;
}
