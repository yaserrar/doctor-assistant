'use client';

import { useActionState } from 'react';
import { FormMessage, secondaryButton } from '~/components/backoffice/form';
import { uploadPrescriptionAction, type FormState } from './actions';
import { PrescriptionFields } from './prescription-fields';

const initial: FormState = { ok: false, message: null, errors: {} };

export function PrescriptionUpload({ patientId, hasCurrent }: { patientId: string; hasCurrent: boolean }) {
  const [state, action, pending] = useActionState(uploadPrescriptionAction, initial);
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="patientId" value={patientId} />
      <PrescriptionFields error={state.errors.file} />
      <div className="flex items-center gap-4">
        <button type="submit" disabled={pending} className={secondaryButton}>
          {pending ? 'Envoi du fichier…' : hasCurrent ? 'Remplacer l’ordonnance' : 'Enregistrer l’ordonnance'}
        </button>
        <FormMessage state={state} />
      </div>
    </form>
  );
}
