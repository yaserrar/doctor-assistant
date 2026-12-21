import { createHmac } from 'node:crypto';
import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resetDatabase } from '~/test/db';
import { prisma } from '~/server/config/prisma';

const processConversation = vi.fn(async () => undefined);
vi.mock('~/server/cabinet/process', () => ({ processConversation }));
// after() needs a live Next request; here the scheduled work runs straight away so the test can see it
vi.mock('next/server', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/server')>()),
  after: (task: () => unknown) => void task(),
}));

const SECRET = 'test-app-secret';
const VERIFY = 'test-verify-token';
const OUR_NUMBER = 'PN-OURS';

async function loadRoute() {
  vi.stubEnv('WHATSAPP_APP_SECRET', SECRET);
  vi.stubEnv('WHATSAPP_VERIFY_TOKEN', VERIFY);
  vi.stubEnv('WHATSAPP_PHONE_NUMBER_ID', OUR_NUMBER);
  vi.resetModules();
  return import('./route');
}

const URL_BASE = 'http://localhost/api/whatsapp/webhook';

function webhook(message: { id: string; from?: string }, phoneNumberId = OUR_NUMBER) {
  return JSON.stringify({
    object: 'whatsapp_business_account',
    entry: [
      {
        id: 'waba',
        changes: [
          {
            field: 'messages',
            value: {
              messaging_product: 'whatsapp',
              metadata: { phone_number_id: phoneNumberId },
              contacts: [{ wa_id: message.from ?? '33600000001', profile: { name: 'Patient' } }],
              messages: [
                {
                  id: message.id,
                  from: message.from ?? '33600000001',
                  timestamp: '1766300000',
                  type: 'document',
                  document: { id: 'MEDIA-1', mime_type: 'application/pdf', filename: 'bilan-P01.pdf', sha256: 'x' },
                },
              ],
            },
          },
        ],
      },
    ],
  });
}

const post = (body: string, signature = `sha256=${createHmac('sha256', SECRET).update(body).digest('hex')}`) =>
  new NextRequest(URL_BASE, { method: 'POST', body, headers: { 'x-hub-signature-256': signature } });

beforeEach(async () => {
  await resetDatabase();
  processConversation.mockClear();
});

describe('GET (Meta verification)', () => {
  it('answers the challenge only with our verify token', async () => {
    const { GET } = await loadRoute();
    const ok = GET(new NextRequest(`${URL_BASE}?hub.mode=subscribe&hub.verify_token=${VERIFY}&hub.challenge=42`));
    expect(ok.status).toBe(200);
    expect(await ok.text()).toBe('42');
    const refused = GET(new NextRequest(`${URL_BASE}?hub.mode=subscribe&hub.verify_token=nope&hub.challenge=42`));
    expect(refused.status).toBe(403);
  });
});

describe('POST (incoming messages)', () => {
  it('stores a signed bilan, acknowledges it and schedules its handling', async () => {
    const { POST } = await loadRoute();
    const response = await POST(post(webhook({ id: 'wamid.A' })));
    expect(response.status).toBe(200);
    const stored = await prisma.message.findUniqueOrThrow({
      where: { wamid: 'wamid.A' },
      include: { conversation: true },
    });
    expect(stored).toMatchObject({
      status: 'RECEIVED',
      direction: 'INBOUND',
      kind: 'DOCUMENT',
      mediaId: 'MEDIA-1',
      fileName: 'bilan-P01.pdf',
      mimeType: 'application/pdf',
    });
    expect(stored.conversation).toMatchObject({ waId: '33600000001', profileName: 'Patient' });
    expect(processConversation).toHaveBeenCalledExactlyOnceWith(stored.conversationId);
  });

  it('refuses a bad signature and stores nothing', async () => {
    const { POST } = await loadRoute();
    const response = await POST(post(webhook({ id: 'wamid.B' }), 'sha256=00'));
    expect(response.status).toBe(401);
    expect(await prisma.message.count()).toBe(0);
    expect(processConversation).not.toHaveBeenCalled();
  });

  it('handles a message delivered twice by Meta only once', async () => {
    const { POST } = await loadRoute();
    const body = webhook({ id: 'wamid.C' });
    expect((await POST(post(body))).status).toBe(200);
    expect((await POST(post(body))).status).toBe(200);
    expect(await prisma.message.count()).toBe(1);
    expect(processConversation).toHaveBeenCalledOnce();
  });

  it('ignores messages sent to another number of the same Meta app', async () => {
    const { POST } = await loadRoute();
    expect((await POST(post(webhook({ id: 'wamid.D' }, 'PN-OTHER')))).status).toBe(200);
    expect(await prisma.message.count()).toBe(0);
  });

  it('acknowledges a payload it does not understand, without retries piling up', async () => {
    const { POST } = await loadRoute();
    expect((await POST(post(JSON.stringify({ object: 'page' })))).status).toBe(200);
    expect(processConversation).not.toHaveBeenCalled();
  });
});
