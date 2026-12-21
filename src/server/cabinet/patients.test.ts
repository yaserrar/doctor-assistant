import { beforeEach, describe, expect, it } from 'vitest';
import { prisma } from '~/server/config/prisma';
import { prescriptionFixture } from '~/test/cabinet';
import { resetDatabase } from '~/test/db';
import {
  CabinetError,
  createPatient,
  patientsForPhone,
  saveSettings,
  setPatientArchived,
  setPrescriptionAuthorized,
  updatePatient,
  uploadPrescription,
} from './patients';

beforeEach(resetDatabase);

describe('patients', () => {
  it('stores the id in upper case and the number as WhatsApp digits', async () => {
    const patient = await createPatient({ id: ' p07 ', name: ' Mme Durand ', phone: '+33 6 12 34 56 78' });
    expect(patient).toMatchObject({ id: 'P07', name: 'Mme Durand', phone: '33612345678' });
  });

  it('refuses a duplicate id, a malformed id or a local number', async () => {
    await createPatient({ id: 'P01', name: '', phone: '+33600000001' });
    await expect(createPatient({ id: 'P01', name: '', phone: '+33600000002' })).rejects.toThrow(CabinetError);
    await expect(createPatient({ id: 'patient 1', name: '', phone: '+33600000002' })).rejects.toThrow(/P01/);
    await expect(createPatient({ id: 'P02', name: '', phone: '06' })).rejects.toThrow(/international/);
  });

  it('lets several patients share a number, and leaves archived ones out of the bot’s view', async () => {
    await createPatient({ id: 'P01', name: '', phone: '+33600000001' });
    await createPatient({ id: 'P03', name: 'Enfant', phone: '+33600000001' });
    expect((await patientsForPhone('33600000001')).map((p) => p.id).sort()).toEqual(['P01', 'P03']);
    await setPatientArchived('P03', true);
    expect((await patientsForPhone('33600000001')).map((p) => p.id)).toEqual(['P01']);
  });

  it('updates the name and number, never the id', async () => {
    await createPatient({ id: 'P01', name: '', phone: '+33600000001' });
    await updatePatient('P01', { name: 'M. Martin', phone: '+33 6 00 00 00 09' });
    expect(await prisma.patient.findUniqueOrThrow({ where: { id: 'P01' } })).toMatchObject({
      name: 'M. Martin',
      phone: '33600000009',
    });
  });
});

describe('prescriptions', () => {
  beforeEach(async () => {
    await createPatient({ id: 'P01', name: '', phone: '+33600000001' });
  });

  it('keeps one current prescription per patient and the replaced versions', async () => {
    const first = await uploadPrescription('P01', { fileName: 'a.pdf', data: await prescriptionFixture('P01') }, true);
    const second = await uploadPrescription(
      'P01',
      { fileName: 'b.pdf', data: await prescriptionFixture('P02') },
      false,
    );

    const all = await prisma.prescription.findMany({ where: { patientId: 'P01' }, orderBy: { createdAt: 'asc' } });
    expect(all.map((p) => [p.id, p.replacedAt === null])).toEqual([
      [first.id, false],
      [second.id, true],
    ]);
    expect((await patientsForPhone('33600000001'))[0]?.prescription).toMatchObject({
      id: second.id,
      authorized: false,
    });
  });

  it('does not create a version when the same file is uploaded again', async () => {
    const data = await prescriptionFixture('P01');
    const first = await uploadPrescription('P01', { fileName: 'a.pdf', data }, false);
    const again = await uploadPrescription('P01', { fileName: 'a.pdf', data }, true);
    expect(again.id).toBe(first.id);
    expect(again.authorized).toBe(true);
    expect(await prisma.prescription.count()).toBe(1);
  });

  it('accepts only a PDF', async () => {
    await expect(uploadPrescription('P01', { fileName: 'x.pdf', data: Buffer.from('GIF89a') }, true)).rejects.toThrow(
      'Ce fichier n’est pas un PDF',
    );
    await expect(uploadPrescription('P01', { fileName: 'x.pdf', data: Buffer.alloc(0) }, true)).rejects.toThrow(
      'Choisissez un fichier PDF',
    );
  });

  it('refuses to change the authorisation of a replaced version', async () => {
    const first = await uploadPrescription('P01', { fileName: 'a.pdf', data: await prescriptionFixture('P01') }, true);
    await uploadPrescription('P01', { fileName: 'b.pdf', data: await prescriptionFixture('P02') }, false);
    await expect(setPrescriptionAuthorized(first.id, true)).rejects.toThrow(/remplacée/);
  });
});

describe('settings', () => {
  it('saves the practice name and time zone, and refuses an unknown zone', async () => {
    await saveSettings({ cabinetName: 'Cabinet Martin', timeZone: 'Africa/Casablanca' });
    expect(await prisma.settings.findUniqueOrThrow({ where: { id: 1 } })).toMatchObject({
      cabinetName: 'Cabinet Martin',
    });
    await expect(saveSettings({ cabinetName: 'X', timeZone: 'Mars/Olympus' })).rejects.toThrow(/Fuseau/);
  });
});
