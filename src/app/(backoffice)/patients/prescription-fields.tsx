import { Field, inputClass } from '~/components/backoffice/form';

/** The PDF and the doctor's authorisation: shared by "new patient" and "replace the prescription". */
export function PrescriptionFields({ error, optional = false }: { error?: string; optional?: boolean }) {
  return (
    <div className="flex flex-col gap-4">
      <Field
        label={optional ? 'Ordonnance (facultatif)' : 'Nouvelle ordonnance'}
        error={error}
        hint="PDF, 10 Mo au plus. Une nouvelle version est envoyée une fois, même si la précédente l’a déjà été"
      >
        <input
          name="file"
          type="file"
          accept="application/pdf,.pdf"
          aria-invalid={Boolean(error)}
          className={`${inputClass} h-auto py-2 text-[14px] file:mr-3 file:rounded-md file:border-0 file:bg-muted file:px-2.5 file:py-1 file:text-[13px] file:text-foreground`}
        />
      </Field>
      <label className="flex items-start gap-3 text-[14px]">
        <input name="authorized" type="checkbox" className="mt-0.5 size-4 accent-[var(--brand)]" />
        <span className="flex flex-col gap-0.5">
          <span>Autoriser l’envoi</span>
          <span className="text-[13px] text-muted-foreground">
            Le patient la reçoit automatiquement à la réception de son prochain bilan
          </span>
        </span>
      </label>
    </div>
  );
}
