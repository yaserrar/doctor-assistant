import 'server-only';
import type { Delivery } from '~/generated/prisma/enums';
import { prisma } from '~/server/config/prisma';
import type { DeliveryUpdate } from './payload';

const RANK: Record<Delivery, number> = { SENT: 1, DELIVERED: 2, READ: 3, FAILED: 4 };

/**
 * Applies WhatsApp's delivery reports to the messages we sent. Reports can arrive late or out of order, so a status
 * never goes backwards (read stays read when a late "delivered" arrives).
 *
 * For a prescription, "failed" means it never reached the patient: the send is marked FAILED, so the patient's next
 * bilan sends it again (the claim in dispatch.ts allows a FAILED send to be retried). Reports for messages we do not
 * know (another app's, or one not recorded yet) are ignored.
 */
export async function recordDeliveries(updates: DeliveryUpdate[]): Promise<number> {
  let applied = 0;
  for (const update of updates) {
    const message = await prisma.message.findUnique({
      where: { wamid: update.wamid },
      select: { id: true, delivery: true, direction: true },
    });
    if (!message || message.direction !== 'OUTBOUND') continue;
    if (message.delivery && RANK[message.delivery] >= RANK[update.status]) continue;

    await prisma.message.update({
      where: { id: message.id },
      data: {
        delivery: update.status,
        deliveryAt: update.at,
        ...(update.status === 'FAILED' ? { status: 'FAILED', error: update.error ?? 'Non distribué' } : {}),
      },
    });

    const dispatch = { outboundWamid: update.wamid };
    if (update.status === 'DELIVERED') {
      await prisma.dispatch.updateMany({ where: { ...dispatch, deliveredAt: null }, data: { deliveredAt: update.at } });
    } else if (update.status === 'READ') {
      await prisma.dispatch.updateMany({ where: { ...dispatch, readAt: null }, data: { readAt: update.at } });
      await prisma.dispatch.updateMany({ where: { ...dispatch, deliveredAt: null }, data: { deliveredAt: update.at } });
    } else if (update.status === 'FAILED') {
      await prisma.dispatch.updateMany({
        where: { ...dispatch, status: 'SENT' },
        data: {
          status: 'FAILED',
          error: `WhatsApp n’a pas pu distribuer l’ordonnance : ${update.error ?? 'raison inconnue'}`,
        },
      });
    }
    applied += 1;
  }
  return applied;
}
