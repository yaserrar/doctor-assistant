'use client';

import { useActionState } from 'react';
import { formatPhone } from '~/lib/format';
import { Field, FormMessage, inputClass, primaryButton } from '~/components/backoffice/form';
import { createPatientAction, updatePatientAction, type FormState } from './actions';
import { PrescriptionFields } from './prescription-fields';

const initial: FormState = { ok: false, message: null, errors: {} };

/** New patient (id, name, number, optionally their prescription) or edit (name and number: the id is fixed). */
export function PatientForm({ patient }: { patient?: { id: string; name: string | null; phone: string } }) {
  const editing = Boolean(patient);
  const [state, action, pending] = useActionState(editing ? updatePatientAction : createPatientAction, initial);

  return (
    <form action={action} className="flex flex-col gap-5" noValidate>
      {patient && <input type="hidden" name="patientId" value={patient.id} />}
      <div className="grid gap-5 sm:grid-cols-[160px_1fr]">
        <Field
          label="Identifiant"
          error={state.errors.id}
          hint={editing ? 'Imprimé sur les bilans : ne change pas' : 'Comme sur ses bilans'}
        >
          <input
            name="id"
            defaultValue={patient?.id}
            disabled={editing}
            placeholder="P03"
            autoComplete="off"
            aria-invalid={Boolean(state.errors.id)}
            className={`${inputClass} font-mono uppercase`}
          />
        </Field>
        <Field label="Nom" error={state.errors.name} hint="Facultatif, visible du cabinet uniquement">
          <input name="name" defaultValue={patient?.name ?? ''} autoComplete="off" className={inputClass} />
        </Field>
      </div>
      <Field
        label="Numéro WhatsApp"
        error={state.errors.phone}
        hint="Au format international. L’ordonnance ne part que vers ce numéro"
      >
        <input
          name="phone"
          type="tel"
          inputMode="tel"
          defaultValue={patient ? formatPhone(patient.phone) : ''}
          placeholder="+33 6 12 34 56 78"
          aria-invalid={Boolean(state.errors.phone)}
          className={`${inputClass} tabular font-mono`}
        />
      </Field>

      {!editing && <PrescriptionFields error={state.errors.file} optional />}

      <div className="flex items-center gap-4">
        <button type="submit" disabled={pending} className={primaryButton}>
          {pending ? 'Enregistrement…' : editing ? 'Enregistrer' : 'Ajouter le patient'}
        </button>
        <FormMessage state={state} />
      </div>
    </form>
  );
}
