import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

/** The PDFs given with the brief: fixtures/bilan-P0x.pdf and config/ordonnances/ordonnance-P0x.pdf. */
export const fixture = (name: string) => readFile(path.resolve(import.meta.dirname, '../../fixtures', name));

export const P01_PHONE = '33600000001';
export const P02_PHONE = '33600000002';
export const STRANGER_PHONE = '33600000099';

export const defaultCabinetYaml = `
cabinet:
  nom: Cabinet de test
patients:
  - id: P01
    telephone: '+33 6 00 00 00 01'
    ordonnance: { fichier: ordonnance-P01.pdf, autorisee: true }
  - id: P02
    telephone: '+33 6 00 00 00 02'
    ordonnance: { fichier: ordonnance-P02.pdf, autorisee: true }
`;

/** A throw-away config folder holding cabinet.yaml and copies of the brief's prescriptions. */
export async function makeConfigDir(yaml = defaultCabinetYaml) {
  const dir = await mkdtemp(path.join(tmpdir(), 'cabinet-'));
  await cp(path.resolve(import.meta.dirname, '../../config/ordonnances'), path.join(dir, 'ordonnances'), {
    recursive: true,
  });
  await writeFile(path.join(dir, 'cabinet.yaml'), yaml);
  return {
    dir,
    writeYaml: (text: string) => writeFile(path.join(dir, 'cabinet.yaml'), text),
    writePrescription: (name: string, data: Buffer) => writeFile(path.join(dir, 'ordonnances', name), data),
    remove: () => rm(dir, { recursive: true, force: true }),
  };
}
