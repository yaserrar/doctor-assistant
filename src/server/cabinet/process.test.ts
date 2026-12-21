import { beforeEach, describe, expect, it } from 'vitest';
import { prisma } from '~/server/config/prisma';
import { recordInbound } from '~/server/whatsapp/inbound';
import type { InboundMessage } from '~/server/whatsapp/payload';
import { fixture, P01_PHONE, P02_PHONE, prescriptionFixture, seedCabinet, STRANGER_PHONE } from '~/test/cabinet';
import { resetDatabase } from '~/test/db';
import { claimDispatch } from './dispatch';
import { setPatientArchived, setPrescriptionAuthorized, updatePatient, uploadPrescription } from './patients';
import { processConversation, type Channel } from './process';

type Sent =
  | { type: 'text'; to: string; text: string; replyTo?: string }
  | { type: 'document'; to: string; fileName: string; data: Buffer; caption: string; replyTo?: string };

/** A WhatsApp double: serves the "downloaded" media and records everything the bot sends. */
function fakeChannel(media: Record<string, Buffer>) {
  const sent: Sent[] = [];
  let failNextDocument = false;
  const channel: Channel = {
    markRead: async () => {},
    download: async (mediaId) => {
      const data = media[mediaId];
      if (!data) throw new Error(`unknown media ${mediaId}`);
      return { data, mimeType: 'application/pdf' };
    },
    sendText: async (to, text, replyTo) => {
      sent.push({ type: 'text', to, text, replyTo });
      return `wamid.out.${sent.length}`;
    },
    sendDocument: async (to, doc, replyTo) => {
      if (failNextDocument) {
        failNextDocument = false;
        throw new Error('WhatsApp API 500: upload failed');
      }
      sent.push({ type: 'document', to, ...doc, replyTo });
      return `wamid.out.${sent.length}`;
    },
  };
  return {
    channel,
    sent,
    documents: () => sent.filter((s) => s.type === 'document'),
    lastText: () => sent.filter((s) => s.type === 'text').at(-1)?.text ?? '',
    failNextDocument: () => {
      failNextDocument = true;
    },
  };
}

let seq = 0;
function inbound(from: string, overrides: Partial<InboundMessage> = {}): InboundMessage {
  seq += 1;
  return {
    wamid: `wamid.in.${seq}`,
    from,
    profileName: null,
    phoneNumberId: 'PN',
    kind: 'DOCUMENT',
    text: null,
    mediaId: 'bilan-P01',
    fileName: 'bilan.pdf',
    mimeType: 'application/pdf',
    timestamp: new Date(Date.UTC(2026, 11, 21, 9, 0, seq)),
    ...overrides,
  };
}

let wa: ReturnType<typeof fakeChannel>;

beforeEach(async () => {
  await resetDatabase();
  await seedCabinet();
  wa = fakeChannel({
    'bilan-P01': await fixture('bilan-P01.pdf'),
    'bilan-P02': await fixture('bilan-P02.pdf'),
    'not-a-pdf': Buffer.from('GIF89a…'),
  });
});

/** The patient sends a message; the bot handles it like the webhook would. */
async function receive(message: InboundMessage) {
  const stored = await recordInbound(message);
  if (!stored) return null;
  await processConversation(stored.conversation.id, { channel: wa.channel });
  return prisma.message.findUniqueOrThrow({ where: { id: stored.message.id } });
}

describe('a patient sends their bilan', () => {
  it('receives their own prescription once, in the same conversation, quoting the bilan', async () => {
    const message = inbound(P01_PHONE);
    const handled = await receive(message);

    expect(handled).toMatchObject({ status: 'PROCESSED', outcome: 'PRESCRIPTION_SENT', patientIds: ['P01'] });
    expect(wa.sent).toHaveLength(1);
    const [doc] = wa.documents();
    expect(doc).toMatchObject({ to: P01_PHONE, fileName: 'ordonnance-P01.pdf', replyTo: message.wamid });
    expect(doc?.type === 'document' && doc.data.equals(await prescriptionFixture('P01'))).toBe(true);

    const dispatch = await prisma.dispatch.findFirstOrThrow();
    expect(dispatch).toMatchObject({ patientId: 'P01', waId: P01_PHONE, status: 'SENT', outboundWamid: 'wamid.out.1' });
    // The bilan is kept for the doctor
    const attachment = await prisma.attachment.findUniqueOrThrow({ where: { messageId: handled!.id } });
    expect(attachment.size).toBe((await fixture('bilan-P01.pdf')).length);
  });

  it('works for each patient with their own number', async () => {
    await receive(inbound(P02_PHONE, { mediaId: 'bilan-P02' }));
    expect(wa.documents()).toMatchObject([{ to: P02_PHONE, fileName: 'ordonnance-P02.pdf' }]);
  });
});

describe('no multiple sends', () => {
  it('ignores a webhook Meta delivers twice', async () => {
    const message = inbound(P01_PHONE);
    await receive(message);
    expect(await receive(message)).toBeNull();
    expect(wa.documents()).toHaveLength(1);
  });

  it('does not send the prescription again when the same bilan is sent again', async () => {
    await receive(inbound(P01_PHONE));
    const second = await receive(inbound(P01_PHONE));

    expect(second?.outcome).toBe('ALREADY_SENT');
    expect(wa.documents()).toHaveLength(1);
    expect(wa.lastText()).toMatch(/déjà été envoyée le \d{1,2} \p{L}+ à \d\d:\d\d/u);
  });

  it('lets only one of two simultaneous claims win', async () => {
    const message = await recordInbound(inbound(P01_PHONE));
    const claim = () =>
      claimDispatch({
        patientId: 'P01',
        prescriptionFile: 'ordonnance-P01.pdf',
        prescriptionSha256: 'abc',
        waId: P01_PHONE,
        messageId: message!.message.id,
      });
    const results = await Promise.all([claim(), claim(), claim()]);
    expect(results.filter((r) => r.claimed)).toHaveLength(1);
    expect(await prisma.dispatch.count()).toBe(1);
  });

  it('two bilans arriving together still give one prescription', async () => {
    const a = await recordInbound(inbound(P01_PHONE));
    await recordInbound(inbound(P01_PHONE));
    const deps = { channel: wa.channel };
    await Promise.all([processConversation(a!.conversation.id, deps), processConversation(a!.conversation.id, deps)]);
    expect(wa.documents()).toHaveLength(1);
    expect(await prisma.message.count({ where: { outcome: 'ALREADY_SENT' } })).toBe(1);
  });

  it('never re-sends a send that was interrupted (it may already be on the patient’s phone)', async () => {
    const message = await recordInbound(inbound(P01_PHONE));
    const prescription = await prisma.prescription.findFirstOrThrow({ where: { patientId: 'P01' } });
    await prisma.dispatch.create({
      data: {
        patientId: 'P01',
        prescriptionFile: prescription.fileName,
        prescriptionId: prescription.id,
        prescriptionSha256: prescription.sha256,
        waId: P01_PHONE,
        messageId: message!.message.id,
        status: 'PENDING',
      },
    });
    await prisma.message.update({ where: { id: message!.message.id }, data: { status: 'PROCESSED' } });

    expect((await receive(inbound(P01_PHONE)))?.outcome).toBe('SEND_IN_DOUBT');
    expect(wa.documents()).toHaveLength(0);
  });

  it('retries a send WhatsApp refused, with the patient’s next bilan', async () => {
    wa.failNextDocument();
    expect((await receive(inbound(P01_PHONE)))?.outcome).toBe('SEND_FAILED');
    expect(wa.lastText()).toContain("l'envoi de l'ordonnance a échoué");
    expect((await prisma.dispatch.findFirstOrThrow()).status).toBe('FAILED');

    expect((await receive(inbound(P01_PHONE)))?.outcome).toBe('PRESCRIPTION_SENT');
    expect(wa.documents()).toHaveLength(1);
    expect(await prisma.dispatch.count()).toBe(1);
  });

  it('sends a new prescription once the doctor replaces the PDF', async () => {
    await receive(inbound(P01_PHONE));
    await uploadPrescription(
      'P01',
      { fileName: 'ordonnance-P01-v2.pdf', data: await prescriptionFixture('P02') },
      true,
    );
    expect((await receive(inbound(P01_PHONE)))?.outcome).toBe('PRESCRIPTION_SENT');
    expect(wa.documents()).toHaveLength(2);
  });
});

describe('no wrong recipient', () => {
  it('sends nothing when a patient forwards another patient’s bilan', async () => {
    const handled = await receive(inbound(P01_PHONE, { mediaId: 'bilan-P02' }));
    expect(handled).toMatchObject({ outcome: 'PATIENT_MISMATCH', patientIds: ['P02'] });
    expect(wa.documents()).toHaveLength(0);
    expect(wa.lastText()).not.toContain('P02');
  });

  it('sends nothing to a number attached to no patient', async () => {
    expect((await receive(inbound(STRANGER_PHONE)))?.outcome).toBe('UNKNOWN_SENDER');
    expect(wa.documents()).toHaveLength(0);
    expect(wa.sent[0]?.to).toBe(STRANGER_PHONE);
  });

  it('holds a prescription the doctor has not authorised', async () => {
    const prescription = await prisma.prescription.findFirstOrThrow({ where: { patientId: 'P01' } });
    await setPrescriptionAuthorized(prescription.id, false);
    expect((await receive(inbound(P01_PHONE)))?.outcome).toBe('NO_PRESCRIPTION');
    expect(wa.documents()).toHaveLength(0);
  });

  it('applies a change made in the back-office to the next message', async () => {
    await updatePatient('P01', { name: '', phone: '+33 6 00 00 00 77' });
    expect((await receive(inbound(P01_PHONE)))?.outcome).toBe('UNKNOWN_SENDER');
    expect((await receive(inbound('33600000077')))?.outcome).toBe('PRESCRIPTION_SENT');
  });

  it('ignores an archived patient', async () => {
    await setPatientArchived('P01', true);
    expect((await receive(inbound(P01_PHONE)))?.outcome).toBe('UNKNOWN_SENDER');
    await setPatientArchived('P01', false);
    expect((await receive(inbound(P01_PHONE)))?.outcome).toBe('PRESCRIPTION_SENT');
  });

  it('sends nothing while the practice is not set up', async () => {
    await prisma.settings.deleteMany();
    const handled = await receive(inbound(P01_PHONE));
    expect(handled).toMatchObject({ outcome: 'CONFIG_ERROR', status: 'PROCESSED' });
    expect(wa.documents()).toHaveLength(0);
  });
});

describe('other messages', () => {
  it('explains what to send in answer to a text', async () => {
    const handled = await receive(inbound(P01_PHONE, { kind: 'TEXT', text: 'Bonjour', mediaId: null }));
    expect(handled?.outcome).toBe('HELP');
    expect(wa.lastText()).toContain("envoyez votre résultat d'analyse au format PDF");
  });

  it('asks for a PDF when the document or photo is not one', async () => {
    expect((await receive(inbound(P01_PHONE, { mediaId: 'not-a-pdf' })))?.outcome).toBe('NOT_PDF');
    expect((await receive(inbound(P01_PHONE, { kind: 'OTHER', mediaId: 'photo' })))?.outcome).toBe('NOT_PDF');
    expect(wa.documents()).toHaveLength(0);
  });

  it('reads a scanned bilan with the AI reader, and still checks the number', async () => {
    const scan = Buffer.from('%PDF-1.4\n%scanned, no text layer\n');
    wa = fakeChannel({ scan });
    wa.channel.readScan = async () => ({ patientIds: ['P02'], looksLikeLabResult: true, source: 'ai' });

    expect((await receive(inbound(P01_PHONE, { mediaId: 'scan' })))?.outcome).toBe('PATIENT_MISMATCH');
    expect((await receive(inbound(P02_PHONE, { mediaId: 'scan' })))?.outcome).toBe('PRESCRIPTION_SENT');
    expect(wa.documents()).toMatchObject([{ to: P02_PHONE, fileName: 'ordonnance-P02.pdf' }]);
  });

  it('answers "unreadable" for a scan when no AI reader is configured', async () => {
    wa = fakeChannel({ scan: Buffer.from('%PDF-1.4\n%scanned\n') });
    expect((await receive(inbound(P01_PHONE, { mediaId: 'scan' })))?.outcome).toBe('UNREADABLE');
  });
});
