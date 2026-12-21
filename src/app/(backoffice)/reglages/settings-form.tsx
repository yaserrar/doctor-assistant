'use client';

import { useActionState } from 'react';
import { Field, FormMessage, inputClass, primaryButton } from '~/components/backoffice/form';
import { saveSettingsAction, type FormState } from '../patients/actions';

const initial: FormState = { ok: false, message: null, errors: {} };

export function SettingsForm({ settings }: { settings: { cabinetName: string; timeZone: string } | null }) {
  const [state, action, pending] = useActionState(saveSettingsAction, initial);
  return (
    <form action={action} className="flex flex-col gap-5" noValidate>
      <Field
        label="Nom du cabinet"
        error={state.errors.cabinetName}
        hint="Il figure dans les messages envoyés aux patients"
      >
        <input
          name="cabinetName"
          defaultValue={settings?.cabinetName ?? ''}
          aria-invalid={Boolean(state.errors.cabinetName)}
          className={inputClass}
        />
      </Field>
      <Field label="Fuseau horaire" error={state.errors.timeZone} hint="Pour les dates des messages et du back-office">
        <input
          name="timeZone"
          defaultValue={settings?.timeZone ?? 'Europe/Paris'}
          aria-invalid={Boolean(state.errors.timeZone)}
          className={`${inputClass} font-mono`}
        />
      </Field>
      <div className="flex items-center gap-4">
        <button type="submit" disabled={pending} className={primaryButton}>
          {pending ? 'Enregistrement…' : 'Enregistrer'}
        </button>
        <FormMessage state={state} />
      </div>
    </form>
  );
}
