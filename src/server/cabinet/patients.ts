import 'server-only';
import { z } from 'zod';
import { Prisma } from '~/generated/prisma/client';
import { prisma } from '~/server/config/prisma';
import { isPdf, sha256 } from './pdf';
import type { CandidatePatient } from './decide';
import { normalizePhone } from './phone';

/**
 * Patients, prescriptions and the practice's settings: every change goes through here, from the back-office and
 * from the initial import (prisma/seed.ts). Messages in French: they are shown to the doctor as they are.
 */

export const MAX_PDF_BYTES = 10 * 1024 * 1024;

export class CabinetError extends Error {
  constructor(
    message: string,
    public field?: string,
  ) {
    super(message);
    this.name = 'CabinetError';
  }
}

export const patientIdSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{1,3}\d{1,6}$/, 'Identifiant attendu comme sur les bilans, par exemple P01');

export const phoneSchema = z
  .string()
  .trim()
  .min(1, 'Numéro requis')
  .transform(normalizePhone)
  .refine(
    (digits) => digits.length >= 8 && digits.length <= 15,
    'Numéro au format international, par exemple +33 6 12 34 56 78',
  );

export const patientSchema = z.object({
  id: patientIdSchema,
  name: z
    .string()
    .trim()
    .max(120)
    .transform((v) => v || null),
  phone: phoneSchema,
});

export const settingsSchema = z.object({
  cabinetName: z.string().trim().min(1, 'Nom du cabinet requis').max(120),
  timeZone: z
    .string()
    .trim()
    .refine((tz) => {
      try {
        new Intl.DateTimeFormat('fr-FR', { timeZone: tz });
        return true;
      } catch {
        return false;
      }
    }, 'Fuseau horaire inconnu, par exemple Europe/Paris'),
});

/** The bot's view: active patients for this number, each with their current prescription (no PDF bytes). */
export async function patientsForPhone(phone: string): Promise<CandidatePatient[]> {
  const patients = await prisma.patient.findMany({
    where: { phone, archivedAt: null },
    include: {
      prescriptions: {
        where: { replacedAt: null },
        select: { id: true, fileName: true, sha256: true, authorized: true },
        take: 1,
      },
    },
  });
  return patients.map((p) => ({ id: p.id, phone: p.phone, prescription: p.prescriptions[0] ?? null }));
}

export const getSettings = () => prisma.settings.findUnique({ where: { id: 1 } });

export async function saveSettings(input: z.input<typeof settingsSchema>) {
  const data = settingsSchema.parse(input);
  return prisma.settings.upsert({ where: { id: 1 }, create: { id: 1, ...data }, update: data });
}

export async function createPatient(input: z.input<typeof patientSchema>) {
  const data = patientSchema.parse(input);
  try {
    return await prisma.patient.create({ data });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002')
      throw new CabinetError(`Le patient ${data.id} existe déjà`, 'id');
    throw error;
  }
}

/** Name and number only: the id is printed on the bilans and recorded in past sends, so it never changes. */
export async function updatePatient(id: string, input: Omit<z.input<typeof patientSchema>, 'id'>) {
  const data = patientSchema.omit({ id: true }).parse(input);
  return prisma.patient.update({ where: { id }, data });
}

export async function setPatientArchived(id: string, archived: boolean) {
  return prisma.patient.update({ where: { id }, data: { archivedAt: archived ? new Date() : null } });
}

/**
 * Makes this PDF the patient's current prescription. The previous one is kept (past sends point to it) and marked
 * replaced. The same file uploaded again changes nothing but the authorisation. A new file is a new version: it
 * will be sent once, even if an older version was already sent.
 */
export async function uploadPrescription(
  patientId: string,
  file: { fileName: string; data: Buffer },
  authorized: boolean,
) {
  if (file.data.length === 0) throw new CabinetError('Choisissez un fichier PDF', 'file');
  if (file.data.length > MAX_PDF_BYTES) throw new CabinetError('Fichier trop lourd (10 Mo au plus)', 'file');
  if (!isPdf(file.data)) throw new CabinetError('Ce fichier n’est pas un PDF', 'file');
  const hash = sha256(file.data);
  const fileName = file.fileName.replace(/[^\w.\- ]+/g, '_').slice(-120) || 'ordonnance.pdf';

  return prisma.$transaction(async (tx) => {
    const current = await tx.prescription.findFirst({ where: { patientId, replacedAt: null } });
    if (current?.sha256 === hash) {
      return tx.prescription.update({ where: { id: current.id }, data: { authorized, fileName } });
    }
    if (current) await tx.prescription.update({ where: { id: current.id }, data: { replacedAt: new Date() } });
    return tx.prescription.create({
      data: { patientId, fileName, sha256: hash, size: file.data.length, data: new Uint8Array(file.data), authorized },
    });
  });
}

/** Authorise or hold the current prescription. A replaced version cannot be changed. */
export async function setPrescriptionAuthorized(prescriptionId: string, authorized: boolean) {
  const updated = await prisma.prescription.updateMany({
    where: { id: prescriptionId, replacedAt: null },
    data: { authorized },
  });
  if (updated.count === 0) throw new CabinetError('Cette ordonnance a été remplacée entre-temps');
}

export const prescriptionData = (id: string) =>
  prisma.prescription.findUniqueOrThrow({ where: { id }, select: { fileName: true, data: true, sha256: true } });
