'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { logger } from '~/server/config/logger';
import {
  CabinetError,
  createPatient,
  saveSettings,
  setPatientArchived,
  setPrescriptionAuthorized,
  updatePatient,
  uploadPrescription,
} from '~/server/cabinet/patients';

export type FormState = { ok: boolean; message: string | null; errors: Record<string, string> };

const initial: FormState = { ok: false, message: null, errors: {} };
const text = (form: FormData, key: string) => (typeof form.get(key) === 'string' ? String(form.get(key)) : '');
const file = (form: FormData, key: string) => {
  const value = form.get(key);
  return value instanceof File && value.size > 0 ? value : null;
};

/** Turns a validation error into one French message per field; anything else is logged and stays generic. */
function toState(error: unknown): FormState {
  if (error instanceof z.ZodError) {
    const errors: Record<string, string> = {};
    for (const issue of error.issues) errors[String(issue.path[0] ?? 'form')] ??= issue.message;
    return { ...initial, errors };
  }
  if (error instanceof CabinetError) {
    return error.field
      ? { ...initial, errors: { [error.field]: error.message } }
      : { ...initial, message: error.message };
  }
  logger.error({ err: error }, 'back-office action failed');
  return { ...initial, message: 'L’enregistrement a échoué. Réessayez.' };
}

function refresh(patientId?: string) {
  revalidatePath('/', 'layout');
  if (patientId) revalidatePath(`/patients/${patientId}`);
}

export async function createPatientAction(_prev: FormState, form: FormData): Promise<FormState> {
  let id: string;
  try {
    const patient = await createPatient({ id: text(form, 'id'), name: text(form, 'name'), phone: text(form, 'phone') });
    id = patient.id;
    const pdf = file(form, 'file');
    if (pdf) {
      await uploadPrescription(
        id,
        { fileName: pdf.name, data: Buffer.from(await pdf.arrayBuffer()) },
        form.get('authorized') === 'on',
      );
    }
  } catch (error) {
    return toState(error);
  }
  refresh(id);
  redirect(`/patients/${id}`);
}

export async function updatePatientAction(_prev: FormState, form: FormData): Promise<FormState> {
  const id = text(form, 'patientId');
  try {
    await updatePatient(id, { name: text(form, 'name'), phone: text(form, 'phone') });
  } catch (error) {
    return toState(error);
  }
  refresh(id);
  return { ...initial, ok: true, message: 'Enregistré' };
}

export async function uploadPrescriptionAction(_prev: FormState, form: FormData): Promise<FormState> {
  const id = text(form, 'patientId');
  const pdf = file(form, 'file');
  if (!pdf) return { ...initial, errors: { file: 'Choisissez un fichier PDF' } };
  try {
    await uploadPrescription(
      id,
      { fileName: pdf.name, data: Buffer.from(await pdf.arrayBuffer()) },
      form.get('authorized') === 'on',
    );
  } catch (error) {
    return toState(error);
  }
  refresh(id);
  return { ...initial, ok: true, message: 'Ordonnance enregistrée' };
}

export async function setAuthorizedAction(form: FormData) {
  await setPrescriptionAuthorized(text(form, 'prescriptionId'), text(form, 'authorized') === 'true');
  refresh(text(form, 'patientId'));
}

export async function setArchivedAction(form: FormData) {
  const id = text(form, 'patientId');
  await setPatientArchived(id, text(form, 'archived') === 'true');
  refresh(id);
}

export async function saveSettingsAction(_prev: FormState, form: FormData): Promise<FormState> {
  try {
    await saveSettings({ cabinetName: text(form, 'cabinetName'), timeZone: text(form, 'timeZone') });
  } catch (error) {
    return toState(error);
  }
  refresh();
  return { ...initial, ok: true, message: 'Enregistré' };
}
