import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { createPatient, saveSettings, uploadPrescription } from '~/server/cabinet/patients';

const root = path.resolve(import.meta.dirname, '../..');

/** The PDFs given with the brief: fixtures/bilan-P0x.pdf and config/ordonnances/ordonnance-P0x.pdf. */
export const fixture = (name: string) => readFile(path.join(root, 'fixtures', name));
export const prescriptionFixture = (id: 'P01' | 'P02') =>
  readFile(path.join(root, 'config/ordonnances', `ordonnance-${id}.pdf`));

export const P01_PHONE = '33600000001';
export const P02_PHONE = '33600000002';
export const STRANGER_PHONE = '33600000099';

/** The practice every test starts from: P01 and P02, each with their own number and an authorised prescription. */
export async function seedCabinet() {
  await saveSettings({ cabinetName: 'Cabinet de test', timeZone: 'Europe/Paris' });
  for (const [id, phone] of [
    ['P01', P01_PHONE],
    ['P02', P02_PHONE],
  ] as const) {
    await createPatient({ id, name: '', phone: `+${phone}` });
    await uploadPrescription(id, { fileName: `ordonnance-${id}.pdf`, data: await prescriptionFixture(id) }, true);
  }
}
