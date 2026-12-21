/**
 * npm run config:check: validates config/cabinet.yaml and the prescription PDFs, and prints what the bot will do
 * for each patient. Run it after editing the configuration.
 */
import 'dotenv/config';
import { loadCabinetConfig, readPrescription } from '../src/server/cabinet/config';

const dir = process.env.CONFIG_DIR || 'config';
try {
  const config = await loadCabinetConfig(dir);
  console.log(`✓ ${dir}/cabinet.yaml valide : ${config.cabinet.nom}, ${config.patients.length} patient(s)\n`);
  for (const p of config.patients) {
    const phone = `+${p.telephone.slice(0, -4).replace(/\d/g, '•')}${p.telephone.slice(-4)}`;
    let status = 'aucune ordonnance';
    if (p.ordonnance) {
      const file = await readPrescription(dir, p.ordonnance.fichier).catch(() => null);
      status = p.ordonnance.autorisee
        ? `envoie ${p.ordonnance.fichier} (sha256 ${file?.sha256.slice(0, 12)}…)`
        : `retient ${p.ordonnance.fichier} (non autorisée)`;
    }
    console.log(`  ${p.id.padEnd(6)} ${phone.padEnd(16)} ${status}`);
  }
} catch (error) {
  console.error(`✗ ${(error as Error).message}`);
  process.exit(1);
}
