import type { Metadata } from 'next';
import { PageHeader, Panel } from '~/components/backoffice/page-header';
import { BackLink } from '../back-link';
import { PatientForm } from '../patient-form';

export const metadata: Metadata = { title: 'Nouveau patient' };

export default function NewPatientPage() {
  return (
    <>
      <BackLink />
      <PageHeader title="Nouveau patient" meta="Son identifiant doit être celui imprimé sur ses bilans" />
      <Panel title="Patient" className="max-w-[640px]">
        <div className="p-5">
          <PatientForm />
        </div>
      </Panel>
    </>
  );
}
