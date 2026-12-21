import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Delivery } from '~/components/backoffice/delivery';
import { secondaryButton } from '~/components/backoffice/form';
import { OutcomeLabel } from '~/components/backoffice/outcome';
import { EmptyState, PageHeader, Panel } from '~/components/backoffice/page-header';
import { Stamp } from '~/components/backoffice/stamp';
import { dateFormatters, formatBytes, formatPhone } from '~/lib/format';
import { getPatient } from '~/server/backoffice/queries';
import { getSettings } from '~/server/cabinet/patients';
import { setArchivedAction } from '../actions';
import { AuthorizeButton } from '../authorize-button';
import { BackLink } from '../back-link';
import { PatientForm } from '../patient-form';
import { PrescriptionUpload } from '../prescription-upload';

export async function generateMetadata({ params }: PageProps<'/patients/[id]'>): Promise<Metadata> {
  return { title: `Patient ${(await params).id}` };
}

export default async function PatientPage({ params }: PageProps<'/patients/[id]'>) {
  const { id } = await params;
  const [patient, settings] = await Promise.all([getPatient(id), getSettings()]);
  if (!patient) notFound();
  const dates = dateFormatters(settings?.timeZone ?? 'Europe/Paris');
  const current = patient.prescriptions.find((p) => !p.replacedAt) ?? null;
  const sends = patient.prescriptions.flatMap((p) => p.dispatches.map((d) => ({ ...d, version: p })));

  return (
    <>
      <BackLink />
      <PageHeader
        title={
          <span className="flex items-center gap-3">
            <Stamp className="h-7 text-[14px]">{patient.id}</Stamp>
            {patient.name ?? 'Patient sans nom'}
          </span>
        }
        meta={
          patient.archivedAt
            ? 'Archivé : le bot ignore ce patient'
            : `Ordonnance envoyée uniquement au ${formatPhone(patient.phone)}`
        }
      />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div className="flex flex-col gap-6">
          <Panel title="Coordonnées">
            <div className="p-5">
              <PatientForm patient={patient} />
            </div>
          </Panel>

          <Panel title="Envois" meta="Une version d’ordonnance part une seule fois">
            {sends.length === 0 ? (
              <EmptyState>Aucune ordonnance envoyée à ce patient.</EmptyState>
            ) : (
              <ul>
                {sends.map((send) => (
                  <li
                    key={send.id}
                    className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3 text-[14px] last:border-0"
                  >
                    <span className="flex flex-col gap-0.5">
                      <span>{send.prescriptionFile}</span>
                      <span className="tabular font-mono text-xs text-muted-foreground">
                        vers {formatPhone(send.waId)}
                      </span>
                    </span>
                    <span className="text-[13px]">
                      <Delivery send={send} when={dates.when} />
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title="Bilans reçus" meta="Ceux qui portent son identifiant">
            {patient.bilans.length === 0 ? (
              <EmptyState>Aucun bilan reçu.</EmptyState>
            ) : (
              <ul>
                {patient.bilans.map((b) => (
                  <li
                    key={b.id}
                    className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3 text-[14px] last:border-0"
                  >
                    <span className="flex flex-col gap-0.5">
                      {b.attachment ? (
                        <a
                          href={`/fichiers/bilans/${b.attachment.id}`}
                          target="_blank"
                          rel="noreferrer"
                          className="underline-offset-4 hover:underline"
                        >
                          {b.fileName ?? 'bilan'}
                        </a>
                      ) : (
                        <span>{b.fileName ?? 'bilan'}</span>
                      )}
                      <span className="tabular text-xs text-muted-foreground">
                        {dates.when(b.createdAt)} · depuis le {formatPhone(b.conversation.waId)}
                      </span>
                    </span>
                    <OutcomeLabel outcome={b.outcome} status="PROCESSED" />
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <form
            action={setArchivedAction}
            className="flex items-center justify-between gap-4 rounded-xl border px-5 py-4"
          >
            <input type="hidden" name="patientId" value={patient.id} />
            <input type="hidden" name="archived" value={String(!patient.archivedAt)} />
            <span className="text-[14px] text-subtle-foreground">
              {patient.archivedAt
                ? 'Restaurer : le bot traitera à nouveau ses bilans'
                : 'Archiver : le bot ignore ce patient, son historique est conservé'}
            </span>
            <button type="submit" className={secondaryButton}>
              {patient.archivedAt ? 'Restaurer' : 'Archiver'}
            </button>
          </form>
        </div>

        <Panel
          title="Ordonnance"
          meta={
            current ? (
              <span className="flex items-center gap-1">
                {current.authorized ? <Stamp tone="ink">Autorisée</Stamp> : <Stamp>Retenue, non envoyée</Stamp>}
                <AuthorizeButton patientId={patient.id} prescriptionId={current.id} authorized={current.authorized} />
              </span>
            ) : undefined
          }
          className="self-start"
        >
          {current ? (
            <div className="flex flex-col gap-4 border-b bg-muted/40 p-5">
              {/* The sheet itself: what the patient receives */}
              <div className="overflow-hidden rounded-md border bg-white shadow-[0_1px_3px_rgba(0,0,0,0.06),0_8px_24px_-12px_rgba(0,0,0,0.12)]">
                <iframe
                  title={`Ordonnance ${patient.id}`}
                  src={`/fichiers/ordonnances/${current.id}#toolbar=0&navpanes=0&view=Fit`}
                  className="aspect-[1/1.2] w-full"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-subtle-foreground">
                <a
                  href={`/fichiers/ordonnances/${current.id}`}
                  target="_blank"
                  rel="noreferrer"
                  className="underline-offset-4 hover:text-foreground hover:underline"
                >
                  {current.fileName}
                </a>
                <span className="tabular">
                  {formatBytes(current.size)} · déposée {dates.when(current.createdAt)}
                </span>
              </div>
            </div>
          ) : (
            <EmptyState>Aucune ordonnance : ses bilans sont reçus, rien n’est envoyé.</EmptyState>
          )}
          <div className="p-5">
            <PrescriptionUpload patientId={patient.id} hasCurrent={Boolean(current)} />
          </div>
          {patient.prescriptions.some((p) => p.replacedAt) && (
            <div className="border-t px-5 py-4">
              <p className="mb-2 text-xs text-muted-foreground">Versions remplacées</p>
              <ul className="flex flex-col gap-1.5 text-[13px]">
                {patient.prescriptions
                  .filter((p) => p.replacedAt)
                  .map((p) => (
                    <li key={p.id} className="flex justify-between gap-3">
                      <a
                        href={`/fichiers/ordonnances/${p.id}`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-subtle-foreground underline-offset-4 hover:text-foreground hover:underline"
                      >
                        {p.fileName}
                      </a>
                      <span className="tabular text-muted-foreground">remplacée {dates.when(p.replacedAt!)}</span>
                    </li>
                  ))}
              </ul>
            </div>
          )}
        </Panel>
      </div>
    </>
  );
}
