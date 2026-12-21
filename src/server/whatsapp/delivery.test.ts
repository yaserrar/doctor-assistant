import { beforeEach, describe, expect, it } from 'vitest';
import { prisma } from '~/server/config/prisma';
import { resetDatabase } from '~/test/db';
import { recordDeliveries } from './delivery';
import { extractStatuses, webhookPayloadSchema } from './payload';

const at = (s: number) => new Date(Date.UTC(2026, 11, 21, 10, 0, s));

async function sentPrescription() {
  const conversation = await prisma.conversation.create({ data: { waId: '33600000001' } });
  const bilan = await prisma.message.create({
    data: {
      conversationId: conversation.id,
      wamid: 'in.1',
      direction: 'INBOUND',
      kind: 'DOCUMENT',
      status: 'PROCESSED',
    },
  });
  await prisma.message.create({
    data: { conversationId: conversation.id, wamid: 'out.1', direction: 'OUTBOUND', kind: 'DOCUMENT', status: 'SENT' },
  });
  return prisma.dispatch.create({
    data: {
      patientId: 'P01',
      prescriptionFile: 'ordonnance-P01.pdf',
      prescriptionSha256: 'abc',
      waId: '33600000001',
      messageId: bilan.id,
      status: 'SENT',
      outboundWamid: 'out.1',
      sentAt: at(0),
    },
  });
}

beforeEach(resetDatabase);

describe('extractStatuses', () => {
  it('reads delivery reports for our number, with the error of a failure', () => {
    const payload = webhookPayloadSchema.parse({
      object: 'whatsapp_business_account',
      entry: [
        {
          id: 'waba',
          changes: [
            {
              field: 'messages',
              value: {
                metadata: { phone_number_id: 'PN1' },
                statuses: [
                  { id: 'out.1', status: 'delivered', timestamp: '1766311200' },
                  {
                    id: 'out.2',
                    status: 'failed',
                    timestamp: '1766311200',
                    errors: [{ code: 131026, title: 'Message undeliverable' }],
                  },
                  { id: 'out.3', status: 'deleted', timestamp: '1766311200' },
                ],
              },
            },
          ],
        },
      ],
    });
    expect(extractStatuses(payload, 'PN1')).toEqual([
      { wamid: 'out.1', status: 'DELIVERED', at: new Date(1766311200 * 1000), error: null },
      { wamid: 'out.2', status: 'FAILED', at: new Date(1766311200 * 1000), error: '131026 Message undeliverable' },
    ]);
    expect(extractStatuses(payload, 'OTHER')).toEqual([]);
  });
});

describe('recordDeliveries', () => {
  it('follows a prescription from sent to delivered to read', async () => {
    const dispatch = await sentPrescription();
    await recordDeliveries([{ wamid: 'out.1', status: 'DELIVERED', at: at(5), error: null }]);
    await recordDeliveries([{ wamid: 'out.1', status: 'READ', at: at(9), error: null }]);

    expect(await prisma.dispatch.findUniqueOrThrow({ where: { id: dispatch.id } })).toMatchObject({
      status: 'SENT',
      deliveredAt: at(5),
      readAt: at(9),
    });
    expect(await prisma.message.findUniqueOrThrow({ where: { wamid: 'out.1' } })).toMatchObject({ delivery: 'READ' });
  });

  it('never goes backwards when reports arrive out of order', async () => {
    await sentPrescription();
    await recordDeliveries([{ wamid: 'out.1', status: 'READ', at: at(9), error: null }]);
    expect(await recordDeliveries([{ wamid: 'out.1', status: 'DELIVERED', at: at(5), error: null }])).toBe(0);
    expect((await prisma.message.findUniqueOrThrow({ where: { wamid: 'out.1' } })).delivery).toBe('READ');
  });

  it('marks an undeliverable prescription FAILED, so the next bilan sends it again', async () => {
    const dispatch = await sentPrescription();
    await recordDeliveries([{ wamid: 'out.1', status: 'FAILED', at: at(5), error: '131026 Message undeliverable' }]);
    const failed = await prisma.dispatch.findUniqueOrThrow({ where: { id: dispatch.id } });
    expect(failed.status).toBe('FAILED');
    expect(failed.error).toContain('131026');
  });

  it('ignores reports for messages it does not know', async () => {
    expect(await recordDeliveries([{ wamid: 'unknown', status: 'READ', at: at(1), error: null }])).toBe(0);
  });
});
