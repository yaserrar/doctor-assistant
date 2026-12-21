import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { extractMessages, webhookPayloadSchema } from './payload';
import { isValidSignature } from './signature';

const secret = 'test-app-secret';
const sign = (body: string, key = secret) => `sha256=${createHmac('sha256', key).update(body).digest('hex')}`;

describe('isValidSignature', () => {
  const body = '{"object":"whatsapp_business_account"}';

  it('accepts a body signed with the app secret', () => {
    expect(isValidSignature(body, sign(body), secret)).toBe(true);
  });

  it('refuses a wrong secret, a changed body, a missing or malformed header', () => {
    expect(isValidSignature(body, sign(body, 'other-secret'), secret)).toBe(false);
    expect(isValidSignature(`${body} `, sign(body), secret)).toBe(false);
    expect(isValidSignature(body, null, secret)).toBe(false);
    expect(isValidSignature(body, 'sha256=zz', secret)).toBe(false);
  });
});

const payload = (messages: unknown[]) =>
  webhookPayloadSchema.parse({
    object: 'whatsapp_business_account',
    entry: [
      {
        id: 'waba',
        changes: [
          {
            field: 'messages',
            value: {
              metadata: { phone_number_id: 'PN1' },
              contacts: [{ wa_id: '33600000001', profile: { name: 'Patient' } }],
              messages,
            },
          },
        ],
      },
    ],
  });

describe('extractMessages', () => {
  it('reads a PDF document with its media id and file name', () => {
    const [message] = extractMessages(
      payload([
        {
          id: 'wamid.1',
          from: '33600000001',
          timestamp: '1766300000',
          type: 'document',
          document: { id: 'MEDIA1', mime_type: 'application/pdf', filename: 'bilan-P01.pdf', sha256: 'abc' },
        },
      ]),
    );
    expect(message).toEqual({
      wamid: 'wamid.1',
      from: '33600000001',
      profileName: 'Patient',
      phoneNumberId: 'PN1',
      kind: 'DOCUMENT',
      text: null,
      mediaId: 'MEDIA1',
      fileName: 'bilan-P01.pdf',
      mimeType: 'application/pdf',
      timestamp: new Date(1766300000 * 1000),
    });
  });

  it('keeps a photo as OTHER with its media, and a text as TEXT', () => {
    const messages = extractMessages(
      payload([
        { id: 'w2', from: '33600000001', timestamp: '1', type: 'image', image: { id: 'IMG', mime_type: 'image/jpeg' } },
        { id: 'w3', from: '33600000001', timestamp: '1', type: 'text', text: { body: 'Bonjour' } },
      ]),
    );
    expect(messages.map((m) => [m.kind, m.mediaId, m.text])).toEqual([
      ['OTHER', 'IMG', null],
      ['TEXT', null, 'Bonjour'],
    ]);
  });
});
