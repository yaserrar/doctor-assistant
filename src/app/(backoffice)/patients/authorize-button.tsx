import { setAuthorizedAction } from './actions';

/** Authorise or hold the current prescription in one click (a form, so it works without JavaScript). */
export function AuthorizeButton({
  patientId,
  prescriptionId,
  authorized,
}: {
  patientId: string;
  prescriptionId: string;
  authorized: boolean;
}) {
  return (
    <form action={setAuthorizedAction}>
      <input type="hidden" name="patientId" value={patientId} />
      <input type="hidden" name="prescriptionId" value={prescriptionId} />
      <input type="hidden" name="authorized" value={String(!authorized)} />
      <button
        type="submit"
        className="rounded-md px-2 py-1 text-[13px] text-subtle-foreground underline-offset-4 transition-colors duration-150 ease-out-quint hover:text-foreground hover:underline focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
      >
        {authorized ? 'Retenir' : 'Autoriser'}
      </button>
    </form>
  );
}
