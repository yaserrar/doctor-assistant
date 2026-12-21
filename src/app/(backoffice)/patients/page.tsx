import { AddCircle, Edit2 } from 'iconsax-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Delivery } from '~/components/backoffice/delivery';
import { primaryButton } from '~/components/backoffice/form';
import { EmptyState, PageHeader, Panel } from '~/components/backoffice/page-header';
import { Stamp } from '~/components/backoffice/stamp';
import { Icon } from '~/components/icon';
import { dateFormatters, formatPhone } from '~/lib/format';
import { listPatients } from '~/server/backoffice/queries';
import { getSettings } from '~/server/cabinet/patients';
import { setArchivedAction } from './actions';
import { AuthorizeButton } from './authorize-button';

export const metadata: Metadata = { title: 'Patients' };

export default async function PatientsPage() {
  const [patients, settings] = await Promise.all([listPatients(), getSettings()]);
  const dates = dateFormatters(settings?.timeZone ?? 'Europe/Paris');
  const active = patients.filter((p) => !p.archivedAt);
  const archived = patients.filter((p) => p.archivedAt);

  return (
    <>
      <PageHeader
        title="Patients"
        meta="Chaque patient reçoit l’ordonnance autorisée, et seulement sur son numéro, quand son bilan arrive"
      >
        <Link href="/patients/nouveau" className={primaryButton}>
          <Icon as={AddCircle} variant="Linear" size={18} />
          Ajouter un patient
        </Link>
      </PageHeader>

      <Panel title="Patients suivis" meta={`${active.length} patient${active.length > 1 ? 's' : ''}`}>
        {active.length === 0 ? (
          <EmptyState>Aucun patient. Ajoutez-en un, ou importez config/cabinet.yaml avec npm run db:seed.</EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] text-left text-[14px]">
              <thead className="text-xs text-muted-foreground">
                <tr className="border-b">
                  <th className="h-10 px-5 font-normal">Patient</th>
                  <th className="px-3 font-normal">Numéro WhatsApp</th>
                  <th className="px-3 font-normal">Ordonnance</th>
                  <th className="px-3 font-normal">Envoi</th>
                  <th className="px-3 font-normal">Dernier envoi</th>
                  <th className="w-12 px-5" />
                </tr>
              </thead>
              <tbody>
                {active.map((p) => (
                  <tr key={p.id} className="border-b last:border-0">
                    <td className="px-5 py-3">
                      <Link
                        href={`/patients/${p.id}`}
                        className="flex items-center gap-3 underline-offset-4 hover:underline"
                      >
                        <Stamp>{p.id}</Stamp>
                        <span className={p.name ? '' : 'text-muted-foreground'}>{p.name ?? 'sans nom'}</span>
                      </Link>
                    </td>
                    <td className="tabular px-3 py-3 font-mono text-[13px] whitespace-nowrap">
                      {formatPhone(p.phone)}
                    </td>
                    <td className="max-w-[240px] px-3 py-3">
                      {p.prescription ? (
                        <a
                          href={`/fichiers/ordonnances/${p.prescription.id}`}
                          target="_blank"
                          rel="noreferrer"
                          className="flex flex-col gap-0.5 underline-offset-4 hover:underline"
                        >
                          <span className="truncate">{p.prescription.fileName}</span>
                          <span className="text-xs text-muted-foreground">
                            déposée {dates.when(p.prescription.createdAt)}
                          </span>
                        </a>
                      ) : (
                        <span className="text-muted-foreground">aucune</span>
                      )}
                    </td>
                    <td className="px-3 py-3">
                      {p.prescription ? (
                        <div className="flex items-center gap-1">
                          {p.prescription.authorized ? <Stamp tone="ink">Autorisée</Stamp> : <Stamp>Retenue</Stamp>}
                          <AuthorizeButton
                            patientId={p.id}
                            prescriptionId={p.prescription.id}
                            authorized={p.prescription.authorized}
                          />
                        </div>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </td>
                    <td className="px-3 py-3 text-[13px]">
                      {p.lastSend ? (
                        <Delivery send={p.lastSend} when={dates.when} />
                      ) : (
                        <span className="text-muted-foreground">jamais</span>
                      )}
                    </td>
                    <td className="px-5 py-3 text-right">
                      <Link
                        href={`/patients/${p.id}`}
                        aria-label={`Modifier ${p.id}`}
                        className="inline-flex size-8 items-center justify-center rounded-lg text-muted-foreground transition-colors duration-150 ease-out-quint hover:bg-muted hover:text-foreground"
                      >
                        <Icon as={Edit2} variant="Linear" size={16} />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {archived.length > 0 && (
        <Panel className="mt-6" title="Archivés" meta="Le bot les ignore ; leur historique est conservé">
          <ul>
            {archived.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-4 border-b px-5 py-3 last:border-0">
                <span className="flex items-center gap-3 text-subtle-foreground">
                  <Stamp>{p.id}</Stamp>
                  {p.name ?? 'sans nom'}
                  <span className="tabular font-mono text-[13px]">{formatPhone(p.phone)}</span>
                </span>
                <form action={setArchivedAction}>
                  <input type="hidden" name="patientId" value={p.id} />
                  <input type="hidden" name="archived" value="false" />
                  <button
                    type="submit"
                    className="text-[13px] text-subtle-foreground underline-offset-4 hover:text-foreground hover:underline"
                  >
                    Restaurer
                  </button>
                </form>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </>
  );
}
