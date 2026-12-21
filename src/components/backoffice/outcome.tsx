import type { Outcome } from '~/generated/prisma/enums';
import { cn } from '~/lib/utils';

const OUTCOMES: Record<Outcome, { label: string; tone: 'success' | 'neutral' | 'warning' | 'danger' }> = {
  PRESCRIPTION_SENT: { label: 'Ordonnance envoyée', tone: 'success' },
  ALREADY_SENT: { label: 'Déjà envoyée, non renvoyée', tone: 'neutral' },
  SEND_IN_DOUBT: { label: 'Envoi interrompu', tone: 'warning' },
  SEND_FAILED: { label: 'Échec d’envoi', tone: 'danger' },
  NO_PRESCRIPTION: { label: 'Pas d’ordonnance autorisée', tone: 'warning' },
  PATIENT_MISMATCH: { label: 'Bilan d’un autre patient', tone: 'danger' },
  UNKNOWN_SENDER: { label: 'Numéro inconnu', tone: 'warning' },
  UNREADABLE: { label: 'Identifiant illisible', tone: 'warning' },
  NOT_LAB_RESULT: { label: 'Pas un résultat d’analyse', tone: 'warning' },
  NOT_PDF: { label: 'Pas un PDF', tone: 'neutral' },
  HELP: { label: 'Message, consignes envoyées', tone: 'neutral' },
  CONFIG_ERROR: { label: 'Cabinet non configuré', tone: 'danger' },
};

const dot = { success: 'bg-success', neutral: 'bg-muted-foreground/50', warning: 'bg-warning', danger: 'bg-danger' };
const text = {
  success: 'text-foreground',
  neutral: 'text-subtle-foreground',
  warning: 'text-foreground',
  danger: 'text-foreground',
};

export const outcomeLabel = (outcome: Outcome) => OUTCOMES[outcome].label;

/** What the bot decided for a message: a status dot and a plain-words label. */
export function OutcomeLabel({ outcome, status }: { outcome: Outcome | null; status: string }) {
  if (!outcome)
    return status === 'FAILED' ? (
      <span className="inline-flex items-center gap-2 text-[14px]">
        <span className="size-1.5 rounded-full bg-danger" />
        Erreur technique
      </span>
    ) : (
      <span className="text-[14px] text-muted-foreground">En cours…</span>
    );
  const { label, tone } = OUTCOMES[outcome];
  return (
    <span className={cn('inline-flex items-center gap-2 text-[14px]', text[tone])}>
      <span className={cn('size-1.5 shrink-0 rounded-full', dot[tone])} />
      {label}
    </span>
  );
}
