import 'server-only';
import { Prisma, type Dispatch } from '~/generated/prisma/client';
import { prisma } from '~/server/config/prisma';

export type Claim = { claimed: true; dispatch: Dispatch } | { claimed: false; existing: Dispatch };

/**
 * Reserves the right to send this exact prescription (patient + sha256 of the file) before sending it. Only one
 * caller can win: the row is unique per (patient, file content), so a second bilan, a retried webhook or two
 * messages processed at once all find the existing row and send nothing.
 *
 * Send at most once: a row left PENDING (the server stopped between WhatsApp and the database) is never re-sent
 * automatically, because the prescription may already be on the patient's phone. Only a FAILED send (WhatsApp
 * refused it, so nothing reached the patient) can be claimed again by the patient's next bilan.
 */
export async function claimDispatch(input: {
  patientId: string;
  prescriptionFile: string;
  prescriptionSha256: string;
  prescriptionId?: string;
  waId: string;
  messageId: string;
}): Promise<Claim> {
  try {
    const dispatch = await prisma.dispatch.create({ data: { ...input, status: 'PENDING' } });
    return { claimed: true, dispatch };
  } catch (error) {
    if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') throw error;
  }

  const key = { patientId: input.patientId, prescriptionSha256: input.prescriptionSha256 };
  const retried = await prisma.dispatch.updateMany({
    where: { ...key, status: 'FAILED' },
    data: {
      status: 'PENDING',
      error: null,
      waId: input.waId,
      messageId: input.messageId,
      deliveredAt: null,
      readAt: null,
    },
  });
  const dispatch = await prisma.dispatch.findUniqueOrThrow({ where: { patientId_prescriptionSha256: key } });
  return retried.count === 1 ? { claimed: true, dispatch } : { claimed: false, existing: dispatch };
}

export function markDispatchSent(id: string, outboundWamid: string) {
  return prisma.dispatch.update({
    where: { id },
    data: { status: 'SENT', outboundWamid, sentAt: new Date(), error: null },
  });
}

export function markDispatchFailed(id: string, error: string) {
  return prisma.dispatch.update({ where: { id }, data: { status: 'FAILED', error: error.slice(0, 1000) } });
}
