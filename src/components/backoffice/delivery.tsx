import { cn } from '~/lib/utils';

export type SendState = {
  status: 'PENDING' | 'SENT' | 'FAILED';
  error?: string | null;
  sentAt: Date | null;
  deliveredAt: Date | null;
  readAt: Date | null;
};

function Ticks({ count, className }: { count: 1 | 2; className?: string }) {
  return (
    <svg viewBox="0 0 18 12" className={cn('h-3 w-[18px] shrink-0', className)} aria-hidden="true">
      <path
        d="M1.5 6.5l3 3 6-7"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {count === 2 && (
        <path
          d="M7.5 9.5l.5.5 6-7.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
}

/**
 * Where the prescription is, as WhatsApp reports it: one tick sent, two ticks delivered, two ink ticks read.
 * A failure or an interrupted send is spelled out: those need someone at the practice.
 */
export function Delivery({ send, when }: { send: SendState; when?: (date: Date) => string }) {
  const at = (date: Date | null) => (date && when ? ` · ${when(date)}` : '');
  if (send.status === 'FAILED')
    return (
      <span className="inline-flex items-center gap-1.5 text-danger" title={send.error ?? undefined}>
        <svg viewBox="0 0 12 12" className="size-3" aria-hidden="true">
          <path d="M2.5 2.5l7 7m0-7l-7 7" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
        Non distribuée
      </span>
    );
  if (send.status === 'PENDING') return <span className="text-warning">Envoi interrompu, à vérifier</span>;
  if (send.readAt)
    return (
      <span className="inline-flex items-center gap-1.5 text-brand">
        <Ticks count={2} />
        Lue{at(send.readAt)}
      </span>
    );
  if (send.deliveredAt)
    return (
      <span className="inline-flex items-center gap-1.5 text-subtle-foreground">
        <Ticks count={2} />
        Distribuée{at(send.deliveredAt)}
      </span>
    );
  return (
    <span className="inline-flex items-center gap-1.5 text-muted-foreground">
      <Ticks count={1} />
      Envoyée{at(send.sentAt)}
    </span>
  );
}
