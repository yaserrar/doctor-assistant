import { z } from 'zod';

/**
 * The parts of Meta's webhook payload this app reads. Everything else is ignored (`z.object` strips unknown
 * keys), so a new field from Meta never breaks parsing.
 * Docs: https://developers.facebook.com/docs/whatsapp/cloud-api/webhooks/payload-examples
 */
const mediaSchema = z.object({
  id: z.string(),
  mime_type: z.string().optional(),
  filename: z.string().optional(),
  caption: z.string().optional(),
});

const messageSchema = z.object({
  id: z.string(), // wamid
  from: z.string(), // sender's WhatsApp ID (phone number, digits only)
  timestamp: z.string(),
  type: z.string(), // text, document, image, audio…
  text: z.object({ body: z.string() }).optional(),
  document: mediaSchema.optional(),
  image: mediaSchema.optional(),
});

const valueSchema = z.object({
  messaging_product: z.literal('whatsapp').optional(),
  metadata: z.object({ phone_number_id: z.string(), display_phone_number: z.string().optional() }),
  contacts: z.array(z.object({ wa_id: z.string(), profile: z.object({ name: z.string() }).optional() })).optional(),
  messages: z.array(messageSchema).optional(),
  statuses: z
    .array(
      z.object({
        id: z.string(), // wamid of the message we sent
        status: z.string(), // sent, delivered, read, failed
        timestamp: z.string().optional(),
        recipient_id: z.string().optional(),
        errors: z.array(z.object({ code: z.number().optional(), title: z.string().optional() })).optional(),
      }),
    )
    .optional(),
});

export const webhookPayloadSchema = z.object({
  object: z.string(),
  entry: z.array(
    z.object({
      id: z.string(),
      changes: z.array(z.object({ field: z.string(), value: valueSchema.optional() })),
    }),
  ),
});

export type WebhookPayload = z.infer<typeof webhookPayloadSchema>;

export type InboundMessage = {
  wamid: string;
  from: string;
  profileName: string | null;
  /** The bot number that received it: lets us ignore events for another number on the same app */
  phoneNumberId: string;
  kind: 'TEXT' | 'DOCUMENT' | 'OTHER';
  text: string | null;
  mediaId: string | null;
  fileName: string | null;
  mimeType: string | null;
  timestamp: Date;
};

/** Flattens a webhook into the patient messages it carries (delivery/read statuses are skipped). */
export function extractMessages(payload: WebhookPayload): InboundMessage[] {
  const result: InboundMessage[] = [];
  for (const entry of payload.entry) {
    for (const change of entry.changes) {
      const value = change.value;
      if (change.field !== 'messages' || !value?.messages) continue;
      for (const m of value.messages) {
        const contact = value.contacts?.find((c) => c.wa_id === m.from);
        // An image of a bilan is kept as OTHER with its media: the bot asks for the PDF.
        const media = m.document ?? m.image;
        result.push({
          wamid: m.id,
          from: m.from,
          profileName: contact?.profile?.name ?? null,
          phoneNumberId: value.metadata.phone_number_id,
          kind: m.type === 'text' ? 'TEXT' : m.type === 'document' ? 'DOCUMENT' : 'OTHER',
          text: m.text?.body ?? media?.caption ?? null,
          mediaId: media?.id ?? null,
          fileName: m.document?.filename ?? null,
          mimeType: media?.mime_type ?? null,
          timestamp: new Date(Number(m.timestamp) * 1000),
        });
      }
    }
  }
  return result;
}

export type DeliveryUpdate = {
  wamid: string;
  status: 'SENT' | 'DELIVERED' | 'READ' | 'FAILED';
  at: Date;
  error: string | null;
};

const DELIVERY = { sent: 'SENT', delivered: 'DELIVERED', read: 'READ', failed: 'FAILED' } as const;

/** Delivery reports for the messages we sent (sent → delivered → read, or failed). Unknown statuses are skipped. */
export function extractStatuses(payload: WebhookPayload, phoneNumberId: string): DeliveryUpdate[] {
  const result: DeliveryUpdate[] = [];
  for (const entry of payload.entry) {
    for (const change of entry.changes) {
      const value = change.value;
      if (change.field !== 'messages' || !value?.statuses || value.metadata.phone_number_id !== phoneNumberId) continue;
      for (const s of value.statuses) {
        const status = DELIVERY[s.status as keyof typeof DELIVERY];
        if (!status) continue;
        const error = s.errors?.[0];
        result.push({
          wamid: s.id,
          status,
          at: s.timestamp ? new Date(Number(s.timestamp) * 1000) : new Date(),
          error: error ? `${error.code ?? ''} ${error.title ?? ''}`.trim() : null,
        });
      }
    }
  }
  return result;
}
