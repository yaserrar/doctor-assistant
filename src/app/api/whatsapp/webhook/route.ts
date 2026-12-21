import { after, type NextRequest } from 'next/server';
import { processConversation } from '~/server/cabinet/process';
import { env, requireEnv } from '~/server/config/env';
import { logger } from '~/server/config/logger';
import { recordInbound } from '~/server/whatsapp/inbound';
import { recordDeliveries } from '~/server/whatsapp/delivery';
import { extractMessages, extractStatuses, webhookPayloadSchema } from '~/server/whatsapp/payload';
import { isValidSignature } from '~/server/whatsapp/signature';

const log = logger.child({ module: 'whatsapp-webhook' });

/**
 * Meta's verification handshake, done once when the webhook URL is saved in the Meta dashboard:
 * GET ?hub.mode=subscribe&hub.verify_token=<ours>&hub.challenge=<random> → answer the challenge as plain text.
 */
export function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const mode = params.get('hub.mode');
  const token = params.get('hub.verify_token');
  const challenge = params.get('hub.challenge');

  if (mode === 'subscribe' && token === requireEnv('WHATSAPP_VERIFY_TOKEN') && challenge) {
    log.info('webhook verified by Meta');
    return new Response(challenge, { status: 200, headers: { 'content-type': 'text/plain' } });
  }
  log.warn({ mode, tokenMatches: token === env.WHATSAPP_VERIFY_TOKEN }, 'webhook verification refused');
  return new Response('Forbidden', { status: 403 });
}

/**
 * Incoming messages and delivery statuses. Checked (signature), stored once per wamid, acknowledged with 200
 * straight away (Meta retries when the answer is slow or not 2xx), then handled in the background.
 */
export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  if (!isValidSignature(rawBody, req.headers.get('x-hub-signature-256'), requireEnv('WHATSAPP_APP_SECRET'))) {
    log.warn('webhook refused: bad or missing signature');
    return new Response('Invalid signature', { status: 401 });
  }

  const parsed = webhookPayloadSchema.safeParse(JSON.parse(rawBody));
  if (!parsed.success) {
    // Acknowledge anyway: a payload we can't read won't become readable on retry.
    log.warn({ issues: parsed.error.issues.slice(0, 3) }, 'webhook payload not understood');
    return new Response('OK', { status: 200 });
  }

  const ourNumber = requireEnv('WHATSAPP_PHONE_NUMBER_ID');
  const toProcess = new Set<string>();
  for (const message of extractMessages(parsed.data)) {
    if (message.phoneNumberId !== ourNumber) continue; // another number on the same Meta app
    const stored = await recordInbound(message);
    if (!stored) {
      log.info({ wamid: message.wamid }, 'duplicate webhook ignored');
      continue;
    }
    log.info({ wamid: message.wamid, kind: message.kind, conversationId: stored.conversation.id }, 'message received');
    toProcess.add(stored.conversation.id);
  }

  // Delivery reports (sent → delivered → read, or failed) for the messages we sent: quick updates, done now.
  const deliveries = await recordDeliveries(extractStatuses(parsed.data, ourNumber));
  if (deliveries) log.debug({ deliveries }, 'delivery reports recorded');

  // Handled after the 200 is sent. Best effort: if the server stops midway, the messages stay RECEIVED and are
  // handled with the sender's next message.
  for (const conversationId of toProcess) after(() => processConversation(conversationId));

  return new Response('OK', { status: 200 });
}
