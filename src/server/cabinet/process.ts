import 'server-only';
import type { Conversation, Message, Outcome } from '~/generated/prisma/client';
import { logger } from '~/server/config/logger';
import { prisma } from '~/server/config/prisma';
import { downloadMedia, markRead, sendDocument, sendText } from '~/server/whatsapp/client';
import { pdfText, readBilanText, type BilanReading } from './bilan';
import { isPdf, sha256 } from './pdf';
import { decide, type Received } from './decide';
import { claimDispatch, markDispatchFailed, markDispatchSent } from './dispatch';
import { prescriptionCaption, replyText } from './messages';
import { getSettings, patientsForPhone, prescriptionData } from './patients';
import { canReadScans, readScannedBilan } from './scan-reader';

const log = logger.child({ module: 'process' });

const TECHNICAL_ERROR_REPLY =
  'Désolé, un problème technique empêche de traiter votre message. Renvoyez-le dans quelques minutes ; si le problème continue, le cabinet vous recontactera.';

/** The outside world: WhatsApp (and Gemini for scans) in production, fakes in tests. */
export type Channel = {
  markRead: (wamid: string) => Promise<void>;
  download: (mediaId: string) => Promise<{ data: Buffer; mimeType: string }>;
  sendText: (to: string, text: string, replyTo?: string) => Promise<string>;
  sendDocument: (
    to: string,
    doc: { data: Buffer; fileName: string; caption: string },
    replyTo?: string,
  ) => Promise<string>;
  /** Reads a scanned PDF (no text layer). Absent = such a PDF is "unreadable". */
  readScan?: (pdf: Buffer) => Promise<BilanReading>;
};

export type Deps = { channel: Channel };

export const whatsappDeps = (): Deps => ({
  channel: {
    markRead,
    download: downloadMedia,
    sendText,
    sendDocument,
    readScan: canReadScans() ? readScannedBilan : undefined,
  },
});

// One conversation is handled by one worker at a time (single instance; with several instances this becomes a
// Postgres advisory lock or a queue keyed by conversation). The database claim in dispatch.ts is what guarantees a
// single send even without this queue.
const queues = new Map<string, Promise<void>>();

/**
 * Handles every message of the conversation that has not been handled yet, oldest first. Safe to call many times:
 * calls for the same conversation wait for each other, and each run picks up whatever is still RECEIVED.
 */
export function processConversation(conversationId: string, deps: Deps = whatsappDeps()): Promise<void> {
  const previous = queues.get(conversationId) ?? Promise.resolve();
  const next = previous
    .then(() => drain(conversationId, deps))
    .catch((error: unknown) => log.error({ err: error, conversationId }, 'processing failed'))
    .finally(() => {
      if (queues.get(conversationId) === next) queues.delete(conversationId);
    });
  queues.set(conversationId, next);
  return next;
}

async function drain(conversationId: string, deps: Deps) {
  const conversation = await prisma.conversation.findUniqueOrThrow({ where: { id: conversationId } });
  for (;;) {
    const message = await prisma.message.findFirst({
      where: { conversationId, direction: 'INBOUND', status: 'RECEIVED' },
      orderBy: { createdAt: 'asc' },
    });
    if (!message) return;
    await handle(conversation, message, deps);
  }
}

async function handle(conversation: Conversation, message: Message, deps: Deps) {
  const { channel } = deps;
  const to = conversation.waId; // every answer goes back to the sender, in the same conversation
  const replyTo = message.wamid ?? undefined;
  if (message.wamid) await channel.markRead(message.wamid);

  try {
    const received = await receive(message, channel);
    const patientIds = received.kind === 'document' && received.isPdf ? received.reading.patientIds : [];

    // Read for every message: a change made in the back-office applies to the next bilan
    const [settings, patients] = await Promise.all([getSettings(), patientsForPhone(to)]);
    if (!settings) {
      log.error('practice not set up (no settings): nothing sent');
      await reply(conversation, replyText('CONFIG_ERROR', { cabinet: '' }), channel, replyTo);
      return finish(message, { outcome: 'CONFIG_ERROR', patientIds, error: 'Réglages du cabinet absents' });
    }

    const decision = decide({ senderWaId: to, received, patients });
    const ctx = { cabinet: settings.cabinetName, timeZone: settings.timeZone };
    log.info(
      { messageId: message.id, patientIds, decision: 'outcome' in decision ? decision.outcome : 'send' },
      'decided',
    );

    if (decision.action === 'reply') {
      await reply(conversation, replyText(decision.outcome, ctx), channel, replyTo);
      return finish(message, { outcome: decision.outcome, patientIds });
    }

    // Send: re-checked here on purpose, the recipient must be the patient's own number.
    const { patient } = decision;
    if (patient.phone !== to) throw new Error('recipient check failed: patient number differs from the sender');
    const prescription = await prescriptionData(patient.prescription.id);

    const claim = await claimDispatch({
      patientId: patient.id,
      prescriptionFile: prescription.fileName,
      prescriptionSha256: prescription.sha256,
      prescriptionId: patient.prescription.id,
      waId: to,
      messageId: message.id,
    });
    if (!claim.claimed) {
      const outcome = claim.existing.status === 'SENT' ? 'ALREADY_SENT' : 'SEND_IN_DOUBT';
      log.info({ dispatchId: claim.existing.id, patientId: patient.id, outcome }, 'prescription not sent again');
      await reply(
        conversation,
        replyText(outcome, { ...ctx, sentAt: claim.existing.sentAt ?? undefined }),
        channel,
        replyTo,
      );
      return finish(message, { outcome, patientIds });
    }

    const caption = prescriptionCaption(settings.cabinetName);
    let wamid: string;
    try {
      wamid = await channel.sendDocument(
        to,
        { data: Buffer.from(prescription.data), fileName: prescription.fileName, caption },
        replyTo,
      );
    } catch (error) {
      log.error({ err: error, dispatchId: claim.dispatch.id }, 'prescription send failed');
      await markDispatchFailed(claim.dispatch.id, (error as Error).message);
      await reply(conversation, replyText('SEND_FAILED', ctx), channel, replyTo);
      return finish(message, { outcome: 'SEND_FAILED', patientIds, error: (error as Error).message });
    }
    await markDispatchSent(claim.dispatch.id, wamid);
    await prisma.message.create({
      data: {
        conversationId: conversation.id,
        wamid,
        direction: 'OUTBOUND',
        kind: 'DOCUMENT',
        text: caption,
        fileName: prescription.fileName,
        mimeType: 'application/pdf',
        patientIds: [patient.id],
        status: 'SENT',
      },
    });
    log.info({ dispatchId: claim.dispatch.id, patientId: patient.id, wamid }, 'prescription sent');
    return finish(message, { outcome: 'PRESCRIPTION_SENT', patientIds });
  } catch (error) {
    log.error({ err: error, messageId: message.id }, 'message handling failed');
    await prisma.message.update({
      where: { id: message.id },
      data: { status: 'FAILED', error: (error as Error).message.slice(0, 1000) },
    });
    await reply(conversation, TECHNICAL_ERROR_REPLY, channel, replyTo);
  }
}

/** Turns the WhatsApp message into what decide() needs: downloads, keeps and reads the PDF. */
async function receive(message: Message, channel: Channel): Promise<Received> {
  if (message.kind !== 'DOCUMENT' || !message.mediaId) {
    // An image (a photo of a bilan) has media but is not a PDF: ask for the PDF.
    return message.mediaId ? { kind: 'document', isPdf: false } : { kind: 'text' };
  }

  const media = await channel.download(message.mediaId);
  await prisma.attachment.create({
    data: {
      messageId: message.id,
      sha256: sha256(media.data),
      fileName: message.fileName,
      mimeType: media.mimeType,
      size: media.data.length,
      data: new Uint8Array(media.data),
    },
  });
  if (!isPdf(media.data)) return { kind: 'document', isPdf: false }; // checked on the bytes, not the announced type

  let reading = readBilanText(await pdfText(media.data));
  if (reading.source === 'none' && channel.readScan) {
    try {
      reading = await channel.readScan(media.data);
    } catch (error) {
      log.warn({ err: error, messageId: message.id }, 'scanned bilan could not be read');
    }
  }
  return { kind: 'document', isPdf: true, reading };
}

async function reply(conversation: Conversation, text: string, channel: Channel, replyTo?: string) {
  let wamid: string | null = null;
  let error: string | null = null;
  try {
    wamid = await channel.sendText(conversation.waId, text, replyTo);
  } catch (e) {
    error = (e as Error).message;
    log.error({ err: e, conversationId: conversation.id }, 'reply failed');
  }
  await prisma.message.create({
    data: {
      conversationId: conversation.id,
      wamid,
      direction: 'OUTBOUND',
      kind: 'TEXT',
      text,
      status: wamid ? 'SENT' : 'FAILED',
      error,
    },
  });
}

function finish(message: Message, result: { outcome: Outcome; patientIds: string[]; error?: string }) {
  return prisma.message.update({
    where: { id: message.id },
    data: { status: 'PROCESSED', outcome: result.outcome, patientIds: result.patientIds, error: result.error ?? null },
  });
}
