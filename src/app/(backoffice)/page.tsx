import type { Metadata } from 'next';
import Link from 'next/link';
import { Delivery } from '~/components/backoffice/delivery';
import { OutcomeLabel } from '~/components/backoffice/outcome';
import { EmptyState, Figure, PageHeader, Panel } from '~/components/backoffice/page-header';
import { Stamp } from '~/components/backoffice/stamp';
import { dateFormatters, formatBytes, formatPhone } from '~/lib/format';
import { cn } from '~/lib/utils';
import { getJournal, getJournalFigures, type JournalEntry, type JournalFilter } from '~/server/backoffice/queries';
import { getSettings } from '~/server/cabinet/patients';

export const metadata: Metadata = { title: 'Bilans et envois' };

const FILTERS: { value: JournalFilter; label: string }[] = [
  { value: 'tous', label: 'Tout' },
  { value: 'a-verifier', label: 'À vérifier' },
  { value: 'envoyees', label: 'Ordonnances envoyées' },
];

export default async function JournalPage({ searchParams }: PageProps<'/'>) {
  const { filtre } = await searchParams;
  const filter = FILTERS.find((f) => f.value === filtre)?.value ?? 'tous';
  const [entries, figures, settings] = await Promise.all([getJournal(filter), getJournalFigures(), getSettings()]);
  const dates = dateFormatters(settings?.timeZone ?? 'Europe/Paris');

  return (
    <>
      <PageHeader
        title="Bilans et envois"
        meta={`${dates.today(new Date())} · chaque bilan reçu sur WhatsApp et ce que l’assistant a fait`}
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <Figure label="Bilans reçus" value={figures.bilans} note="7 derniers jours" />
        <Figure label="Ordonnances envoyées" value={figures.sent} note="7 derniers jours" />
        <Figure
          label="Lues par le patient"
          value={figures.sent ? `${figures.read} sur ${figures.sent}` : '—'}
          note="ordonnances envoyées ces 7 jours"
        />
        <Figure
          label="À vérifier"
          value={<span className={figures.attention ? 'text-warning' : undefined}>{figures.attention}</span>}
          note="aucune ordonnance partie : le cabinet décide"
        />
      </div>

      <Panel
        className="mt-6"
        title="Messages reçus"
        meta={
          <nav aria-label="Filtrer" className="flex gap-1">
            {FILTERS.map((f) => (
              <Link
                key={f.value}
                href={f.value === 'tous' ? '/' : `/?filtre=${f.value}`}
                aria-current={f.value === filter ? 'page' : undefined}
                className={cn(
                  'rounded-md px-2.5 py-1 text-[13px] transition-colors duration-150 ease-out-quint',
                  f.value === filter
                    ? 'bg-foreground/[0.06] text-foreground'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {f.label}
              </Link>
            ))}
          </nav>
        }
      >
        {entries.length === 0 ? (
          <EmptyState>{filter === 'a-verifier' ? 'Rien à vérifier.' : 'Aucun message reçu pour le moment.'}</EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[960px] text-left text-[14px]">
              <thead className="text-xs text-muted-foreground">
                <tr className="border-b">
                  <th className="h-10 px-5 font-normal">Reçu</th>
                  <th className="px-3 font-normal">Expéditeur</th>
                  <th className="px-3 font-normal">Document</th>
                  <th className="px-3 font-normal">Identifiant lu</th>
                  <th className="px-3 font-normal">Décision</th>
                  <th className="px-5 font-normal">Ordonnance</th>
                </tr>
              </thead>
              <tbody>
                {entries.map((entry) => (
                  <Row key={entry.id} entry={entry} when={dates.when} />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </>
  );
}

function Row({ entry, when }: { entry: JournalEntry; when: (d: Date) => string }) {
  const { send } = entry;
  return (
    <tr className="border-b align-top last:border-0">
      <td className="tabular px-5 py-3.5 whitespace-nowrap text-subtle-foreground">{when(entry.createdAt)}</td>
      <td className="px-3 py-3.5">
        <div className="flex flex-col gap-1">
          <span className="tabular font-mono text-[13px] whitespace-nowrap">
            {formatPhone(entry.conversation.waId)}
          </span>
          <span className="text-xs text-muted-foreground">
            {entry.phonePatients.length
              ? entry.phonePatients.map((p) => p.name ?? p.id).join(', ')
              : 'aucun patient sur ce numéro'}
          </span>
        </div>
      </td>
      <td className="max-w-[260px] px-3 py-3.5">
        {entry.attachment ? (
          <a
            href={`/fichiers/bilans/${entry.attachment.id}`}
            target="_blank"
            rel="noreferrer"
            className="flex flex-col gap-1 underline-offset-4 hover:underline"
          >
            <span className="truncate">{entry.fileName ?? 'document'}</span>
            <span className="text-xs text-muted-foreground">{formatBytes(entry.attachment.size)}</span>
          </a>
        ) : (
          <span className="line-clamp-2 text-subtle-foreground">
            {entry.text ? `« ${entry.text} »` : entry.kind === 'OTHER' ? 'Photo ou autre média' : '—'}
          </span>
        )}
      </td>
      <td className="px-3 py-3.5">
        {entry.patientIds.length ? (
          <span className="flex flex-wrap gap-1">
            {entry.patientIds.map((id) => (
              <Stamp key={id}>{id}</Stamp>
            ))}
          </span>
        ) : (
          <span className="text-muted-foreground">—</span>
        )}
      </td>
      <td className="px-3 py-3.5">
        <OutcomeLabel outcome={entry.outcome} status={entry.status} />
      </td>
      <td className="px-5 py-3.5">
        {send ? (
          <div className="flex flex-col gap-1">
            <Link href={`/patients/${send.patientId}`} className="truncate underline-offset-4 hover:underline">
              {send.prescriptionFile}
            </Link>
            <span className="text-xs">
              {entry.sendIsEarlier && <span className="text-muted-foreground">envoi précédent · </span>}
              <Delivery send={send} when={when} />
            </span>
          </div>
        ) : (
          <span className="text-muted-foreground">—</span>
        )}
      </td>
    </tr>
  );
}
