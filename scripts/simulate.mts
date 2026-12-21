/**
 * npm run simulate -- <file.pdf> --from <+33 6…>: sends a document to the bot as if it came from WhatsApp, without
 * WhatsApp. Uses the real configuration (config/) and the dev database; prints what the bot would send.
 * Example: npm run simulate -- fixtures/bilan-P01.pdf --from "+212 6 59 40 98 82"
 *          npm run simulate -- --text "Bonjour" --from "+212 6 59 40 98 82"
 */
import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { normalizePhone } from '../src/server/cabinet/phone';
import { processConversation, type Channel } from '../src/server/cabinet/process';
import { canReadScans, readScannedBilan } from '../src/server/cabinet/scan-reader';
import { env } from '../src/server/config/env';
import { prisma } from '../src/server/config/prisma';
import { recordInbound } from '../src/server/whatsapp/inbound';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { from: { type: 'string' }, text: { type: 'string' } },
});
if (!values.from || (!positionals[0] && !values.text)) {
  console.error('Usage: npm run simulate -- <file.pdf> --from "+33 6 12 34 56 78"   (or --text "Bonjour")');
  process.exit(1);
}

const file = positionals[0];
const data = file ? await readFile(file) : null;
const from = normalizePhone(values.from);

const channel: Channel = {
  markRead: async () => {},
  download: async () => ({ data: data!, mimeType: 'application/pdf' }),
  sendText: async (to, text) => {
    console.log(`\n→ +${to} (texte)\n  ${text}`);
    return `sim.${Date.now()}.${Math.random()}`;
  },
  sendDocument: async (to, doc) => {
    console.log(`\n→ +${to} (document) ${doc.fileName}, ${doc.data.length} octets\n  ${doc.caption}`);
    return `sim.${Date.now()}.${Math.random()}`;
  },
  readScan: canReadScans() ? readScannedBilan : undefined,
};

const stored = await recordInbound({
  wamid: `sim.in.${Date.now()}`,
  from,
  profileName: 'Simulation',
  phoneNumberId: 'simulation',
  kind: data ? 'DOCUMENT' : 'TEXT',
  text: values.text ?? null,
  mediaId: data ? 'simulated' : null,
  fileName: file ? path.basename(file) : null,
  mimeType: data ? 'application/pdf' : null,
  timestamp: new Date(),
});
console.log(`← +${from} ${file ? path.basename(file) : `« ${values.text} »`}`);
await processConversation(stored!.conversation.id, { channel, configDir: env.CONFIG_DIR });
const handled = await prisma.message.findUniqueOrThrow({ where: { id: stored!.message.id } });
console.log(`\nDécision : ${handled.outcome} (identifiants lus : ${handled.patientIds.join(', ') || 'aucun'})`);
await prisma.$disconnect();
