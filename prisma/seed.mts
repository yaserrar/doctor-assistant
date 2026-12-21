/**
 * npm run db:seed: imports config/cabinet.yaml (practice name, patients, their prescription PDFs from
 * config/ordonnances/) into the database. After that, everything is edited in the back-office.
 * Safe to run again: it creates or updates, never deletes, and a PDF already imported is not duplicated.
 */
import 'dotenv/config';
import { loadCabinetConfig, readPrescription } from '../src/server/cabinet/config';
import { createPatient, saveSettings, updatePatient, uploadPrescription } from '../src/server/cabinet/patients';
import { prisma } from '../src/server/config/prisma';

const dir = process.env.CONFIG_DIR || 'config';

try {
  const config = await loadCabinetConfig(dir);
  await saveSettings({ cabinetName: config.cabinet.nom, timeZone: config.cabinet.fuseau_horaire });
  console.log(`Cabinet : ${config.cabinet.nom}`);

  for (const p of config.patients) {
    const exists = await prisma.patient.findUnique({ where: { id: p.id } });
    const input = { name: p.nom ?? '', phone: `+${p.telephone}` };
    if (exists) await updatePatient(p.id, input);
    else await createPatient({ id: p.id, ...input });

    let note = 'sans ordonnance';
    if (p.ordonnance) {
      const file = await readPrescription(dir, p.ordonnance.fichier);
      await uploadPrescription(p.id, { fileName: file.fileName, data: file.data }, p.ordonnance.autorisee);
      note = `${file.fileName} (${p.ordonnance.autorisee ? 'autorisée' : 'non autorisée'})`;
    }
    console.log(`  ${exists ? 'mis à jour' : 'créé     '} ${p.id}  ${note}`);
  }
} catch (error) {
  console.error(`✗ ${(error as Error).message}`);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
