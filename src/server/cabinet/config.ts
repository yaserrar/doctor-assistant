import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { parse } from 'yaml';
import { z } from 'zod';
import { normalizePhone } from './phone';

/**
 * The doctor's configuration: config/cabinet.yaml (patients, their number, the prescription the doctor authorises)
 * and config/ordonnances/ (the PDFs). Edited without touching code, and read again for every message, so a change
 * applies to the next bilan without a restart. Keys are in French because the doctor edits this file.
 */

const fileName = z
  .string()
  .trim()
  .regex(/^(?!\.)[\w.\- ]+\.pdf$/i, 'nom de fichier PDF simple attendu (ex. ordonnance-P01.pdf), sans dossier');

const patientSchema = z.object({
  id: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{1,3}\d{1,6}$/, 'identifiant attendu comme sur les bilans, ex. P01'),
  nom: z.string().trim().min(1).optional(),
  telephone: z
    .union([z.string(), z.number()])
    .transform((v) => normalizePhone(String(v)))
    .refine(
      (digits) => digits.length >= 8 && digits.length <= 15,
      'numéro au format international attendu, ex. +33 6 12 34 56 78',
    ),
  ordonnance: z
    .object({
      fichier: fileName,
      autorisee: z.boolean({ error: 'autorisee doit valoir true ou false' }),
    })
    .optional(),
});

const cabinetSchema = z
  .object({
    cabinet: z.object({
      nom: z.string().trim().min(1, 'nom du cabinet requis'),
      fuseau_horaire: z.string().default('Europe/Paris'),
    }),
    patients: z.array(patientSchema).default([]),
  })
  .superRefine((config, ctx) => {
    const seen = new Set<string>();
    config.patients.forEach((patient, index) => {
      if (seen.has(patient.id))
        ctx.addIssue({
          code: 'custom',
          path: ['patients', index, 'id'],
          message: `identifiant ${patient.id} en double`,
        });
      seen.add(patient.id);
    });
  });

export type CabinetConfig = z.infer<typeof cabinetSchema>;
export type PatientConfig = CabinetConfig['patients'][number];

export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConfigError';
  }
}

export const configPaths = (configDir: string) => ({
  cabinet: path.resolve(configDir, 'cabinet.yaml'),
  prescriptions: path.resolve(configDir, 'ordonnances'),
});

/** Parses and validates cabinet.yaml (text). Errors are listed in French, one per line, with where they are. */
export function parseCabinetConfig(yamlText: string): CabinetConfig {
  let raw: unknown;
  try {
    raw = parse(yamlText);
  } catch (error) {
    throw new ConfigError(`cabinet.yaml illisible : ${(error as Error).message}`);
  }
  const result = cabinetSchema.safeParse(raw);
  if (!result.success) {
    const lines = result.error.issues.map((issue) => `- ${issue.path.join('.') || '(racine)'} : ${issue.message}`);
    throw new ConfigError(`cabinet.yaml invalide :\n${lines.join('\n')}`);
  }
  return result.data;
}

/** Reads config/cabinet.yaml and checks that every authorised prescription file exists and is a PDF. */
export async function loadCabinetConfig(configDir: string): Promise<CabinetConfig> {
  const paths = configPaths(configDir);
  let text: string;
  try {
    text = await readFile(paths.cabinet, 'utf8');
  } catch {
    throw new ConfigError(`${paths.cabinet} introuvable (copiez config/cabinet.example.yaml en cabinet.yaml)`);
  }
  const config = parseCabinetConfig(text);

  const problems: string[] = [];
  for (const patient of config.patients) {
    if (!patient.ordonnance?.autorisee) continue;
    try {
      await readPrescription(configDir, patient.ordonnance.fichier);
    } catch (error) {
      problems.push(`- ${patient.id} : ${(error as Error).message}`);
    }
  }
  if (problems.length)
    throw new ConfigError(`ordonnances autorisées introuvables ou invalides :\n${problems.join('\n')}`);
  return config;
}

export type Prescription = { fileName: string; data: Buffer; sha256: string };

/** Reads one prescription PDF from config/ordonnances. Its sha256 identifies this exact version of the file. */
export async function readPrescription(configDir: string, file: string): Promise<Prescription> {
  const name = fileName.parse(file);
  let data: Buffer;
  try {
    data = await readFile(path.join(configPaths(configDir).prescriptions, name));
  } catch {
    throw new ConfigError(`fichier ordonnances/${name} introuvable`);
  }
  if (!isPdf(data)) throw new ConfigError(`ordonnances/${name} n'est pas un PDF`);
  return { fileName: name, data, sha256: sha256(data) };
}

export const isPdf = (data: Buffer) => data.subarray(0, 5).toString('latin1') === '%PDF-';
export const sha256 = (data: Buffer) => createHash('sha256').update(data).digest('hex');
