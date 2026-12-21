import 'server-only';
import { env, requireEnv } from '~/server/config/env';
import { logger } from '~/server/config/logger';

/** WhatsApp Cloud API calls (Graph API). The doctor's number and token come from .env only. */

const log = logger.child({ module: 'whatsapp-client' });
const MAX_TEXT_LENGTH = 4096; // WhatsApp's limit for a text message
const MAX_DOWNLOAD_BYTES = 20 * 1024 * 1024;

const graphUrl = (path: string) => `https://graph.facebook.com/${env.WHATSAPP_GRAPH_VERSION}/${path}`;
const authHeaders = () => ({ Authorization: `Bearer ${requireEnv('WHATSAPP_ACCESS_TOKEN')}` });
const ourNumber = () => requireEnv('WHATSAPP_PHONE_NUMBER_ID');

export class WhatsAppApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public body: unknown,
  ) {
    super(message);
    this.name = 'WhatsAppApiError';
  }
}

async function graph<T>(path: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const { json, ...rest } = init ?? {};
  const response = await fetch(graphUrl(path), {
    ...rest,
    body: json === undefined ? rest.body : JSON.stringify(json),
    headers: { ...authHeaders(), ...(json === undefined ? {} : { 'content-type': 'application/json' }) },
    signal: AbortSignal.timeout(30_000),
  });
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message = (body as { error?: { message?: string } } | null)?.error?.message ?? response.statusText;
    throw new WhatsAppApiError(`WhatsApp API ${response.status}: ${message}`, response.status, body);
  }
  return body as T;
}

async function sendMessage(to: string, message: Record<string, unknown>, replyTo?: string): Promise<string> {
  const result = await graph<{ messages: { id: string }[] }>(`${ourNumber()}/messages`, {
    method: 'POST',
    json: {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to,
      ...(replyTo ? { context: { message_id: replyTo } } : {}),
      ...message,
    },
  });
  const wamid = result.messages[0]?.id;
  if (!wamid) throw new WhatsAppApiError('WhatsApp API returned no message id', 200, result);
  return wamid;
}

/** Sends a text message, quoting `replyTo` when given, and returns its wamid. */
export function sendText(to: string, body: string, replyTo?: string): Promise<string> {
  const text = body.length > MAX_TEXT_LENGTH ? `${body.slice(0, MAX_TEXT_LENGTH - 1)}…` : body;
  return sendMessage(to, { type: 'text', text: { body: text, preview_url: false } }, replyTo);
}

/**
 * Sends a PDF: uploaded to WhatsApp first (POST /{phone-number-id}/media), then sent as a document message in the
 * conversation, quoting the bilan it answers. Returns the wamid of the document message.
 */
export async function sendDocument(
  to: string,
  document: { data: Buffer; fileName: string; caption: string },
  replyTo?: string,
): Promise<string> {
  const form = new FormData();
  form.append('messaging_product', 'whatsapp');
  form.append('type', 'application/pdf');
  form.append('file', new Blob([new Uint8Array(document.data)], { type: 'application/pdf' }), document.fileName);
  const media = await graph<{ id: string }>(`${ourNumber()}/media`, { method: 'POST', body: form });

  return sendMessage(
    to,
    { type: 'document', document: { id: media.id, filename: document.fileName, caption: document.caption } },
    replyTo,
  );
}

/** Blue ticks on the received message. Cosmetic: a failure is logged, never thrown. */
export async function markRead(wamid: string): Promise<void> {
  try {
    await graph(`${ourNumber()}/messages`, {
      method: 'POST',
      json: { messaging_product: 'whatsapp', status: 'read', message_id: wamid },
    });
  } catch (error) {
    log.warn({ err: error, wamid }, 'could not mark the message as read');
  }
}

/** Downloads a received media: first its short-lived URL, then the bytes, both with the access token. */
export async function downloadMedia(mediaId: string): Promise<{ data: Buffer; mimeType: string }> {
  const media = await graph<{ url: string; mime_type: string; file_size?: number }>(mediaId);
  if (media.file_size && media.file_size > MAX_DOWNLOAD_BYTES)
    throw new WhatsAppApiError(`Media too large: ${media.file_size} bytes`, 413, null);
  const response = await fetch(media.url, { headers: authHeaders(), signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new WhatsAppApiError(`Media download failed: ${response.status}`, response.status, null);
  return { data: Buffer.from(await response.arrayBuffer()), mimeType: media.mime_type };
}
