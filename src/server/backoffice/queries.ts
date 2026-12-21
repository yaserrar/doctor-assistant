import 'server-only';
import type { Outcome } from '~/generated/prisma/enums';
import { env } from '~/server/config/env';
import { logger } from '~/server/config/logger';
import { prisma } from '~/server/config/prisma';

/**
 * Read-only queries for the back-office pages. PDF bytes are never loaded here: files are served by the
 * /fichiers routes, one at a time.
 */

/** Outcomes the practice should look at: the bot sent nothing, or is not sure it did. */
export const ATTENTION: Outcome[] = [
  'SEND_IN_DOUBT',
  'SEND_FAILED',
  'NO_PRESCRIPTION',
  'PATIENT_MISMATCH',
  'UNKNOWN_SENDER',
  'UNREADABLE',
  'NOT_LAB_RESULT',
  'CONFIG_ERROR',
];

export type JournalFilter = 'tous' | 'a-verifier' | 'envoyees';

const dispatchSelect = {
  id: true,
  patientId: true,
  prescriptionFile: true,
  prescriptionId: true,
  status: true,
  error: true,
  sentAt: true,
  deliveredAt: true,
  readAt: true,
  waId: true,
} as const;

export async function getJournal(filter: JournalFilter) {
  const outcome =
    filter === 'a-verifier'
      ? { in: ATTENTION }
      : filter === 'envoyees'
        ? { in: ['PRESCRIPTION_SENT', 'ALREADY_SENT'] as Outcome[] }
        : undefined;
  const messages = await prisma.message.findMany({
    where: { direction: 'INBOUND', ...(outcome ? { outcome } : {}) },
    orderBy: { createdAt: 'desc' },
    take: 100,
    select: {
      id: true,
      kind: true,
      text: true,
      fileName: true,
      patientIds: true,
      outcome: true,
      status: true,
      error: true,
      createdAt: true,
      conversation: { select: { waId: true, profileName: true } },
      attachment: { select: { id: true, size: true } },
      dispatches: { select: dispatchSelect },
    },
  });

  // Who the numbers belong to, and for "already sent" bilans, the send they refer to
  const phones = [...new Set(messages.map((m) => m.conversation.waId))];
  const [patients, earlierSends] = await Promise.all([
    prisma.patient.findMany({ where: { phone: { in: phones } }, select: { id: true, name: true, phone: true } }),
    prisma.dispatch.findMany({
      where: { waId: { in: phones }, status: 'SENT' },
      orderBy: { sentAt: 'desc' },
      select: dispatchSelect,
    }),
  ]);

  return messages.map((m) => {
    const ownSend = m.dispatches[0] ?? null;
    const earlier =
      !ownSend && m.outcome === 'ALREADY_SENT'
        ? (earlierSends.find((d) => m.patientIds.includes(d.patientId)) ?? null)
        : null;
    return {
      ...m,
      phonePatients: patients.filter((p) => p.phone === m.conversation.waId),
      send: ownSend ?? earlier,
      sendIsEarlier: Boolean(earlier),
    };
  });
}

export type JournalEntry = Awaited<ReturnType<typeof getJournal>>[number];

export async function getJournalFigures(now = new Date()) {
  const since = new Date(now.getTime() - 7 * 86_400_000);
  const [bilans, sent, read, attention] = await Promise.all([
    prisma.message.count({ where: { direction: 'INBOUND', kind: 'DOCUMENT', createdAt: { gte: since } } }),
    prisma.dispatch.count({ where: { status: 'SENT', sentAt: { gte: since } } }),
    prisma.dispatch.count({ where: { status: 'SENT', sentAt: { gte: since }, readAt: { not: null } } }),
    prisma.message.count({ where: { direction: 'INBOUND', outcome: { in: ATTENTION }, createdAt: { gte: since } } }),
  ]);
  return { bilans, sent, read, attention };
}

export async function countAttention(now = new Date()) {
  const since = new Date(now.getTime() - 7 * 86_400_000);
  return prisma.message.count({
    where: { direction: 'INBOUND', outcome: { in: ATTENTION }, createdAt: { gte: since } },
  });
}

export async function listPatients() {
  const patients = await prisma.patient.findMany({
    orderBy: { id: 'asc' },
    include: {
      prescriptions: {
        where: { replacedAt: null },
        select: { id: true, fileName: true, size: true, authorized: true, createdAt: true },
        take: 1,
      },
    },
  });
  const lastSends = await prisma.dispatch.findMany({
    where: { patientId: { in: patients.map((p) => p.id) }, status: { in: ['SENT', 'FAILED', 'PENDING'] } },
    orderBy: { createdAt: 'desc' },
    select: dispatchSelect,
  });
  return patients.map((p) => ({
    ...p,
    prescription: p.prescriptions[0] ?? null,
    lastSend: lastSends.find((d) => d.patientId === p.id) ?? null,
  }));
}

export async function getPatient(id: string) {
  const patient = await prisma.patient.findUnique({
    where: { id },
    include: {
      prescriptions: {
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          fileName: true,
          size: true,
          authorized: true,
          createdAt: true,
          replacedAt: true,
          dispatches: { select: dispatchSelect, orderBy: { createdAt: 'desc' } },
        },
      },
    },
  });
  if (!patient) return null;
  const bilans = await prisma.message.findMany({
    where: { direction: 'INBOUND', kind: 'DOCUMENT', patientIds: { has: id } },
    orderBy: { createdAt: 'desc' },
    take: 20,
    select: {
      id: true,
      fileName: true,
      outcome: true,
      createdAt: true,
      conversation: { select: { waId: true } },
      attachment: { select: { id: true } },
    },
  });
  return { ...patient, bilans };
}

export async function getPatientForEdit(id: string) {
  return prisma.patient.findUnique({ where: { id }, select: { id: true, name: true, phone: true, archivedAt: true } });
}

let numberCache: { at: number; value: string | null } | null = null;

/** The doctor's number as WhatsApp shows it ("+1 555-655-4765"), read from Meta and cached for 10 minutes. */
export async function getWhatsAppNumber(): Promise<{ id: string | null; display: string | null }> {
  const id = env.WHATSAPP_PHONE_NUMBER_ID ?? null;
  if (!id || !env.WHATSAPP_ACCESS_TOKEN) return { id, display: null };
  if (numberCache && Date.now() - numberCache.at < 600_000) return { id, display: numberCache.value };
  try {
    const response = await fetch(
      `https://graph.facebook.com/${env.WHATSAPP_GRAPH_VERSION}/${id}?fields=display_phone_number`,
      { headers: { Authorization: `Bearer ${env.WHATSAPP_ACCESS_TOKEN}` }, signal: AbortSignal.timeout(5_000) },
    );
    const body = (await response.json()) as { display_phone_number?: string };
    numberCache = { at: Date.now(), value: body.display_phone_number ?? null };
  } catch (error) {
    logger.warn({ err: error }, 'could not read the WhatsApp number from Meta');
    numberCache = { at: Date.now(), value: null };
  }
  return { id, display: numberCache.value };
}
