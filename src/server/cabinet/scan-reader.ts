import 'server-only';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { env, requireEnv } from '~/server/config/env';
import type { BilanReading } from './bilan';

/**
 * Fallback for a scanned bilan (a PDF with no text layer): Gemini reads the patient id from the page images.
 * The model only reads: the decision stays in decide(), so a misread id can at worst be refused (the id must
 * belong to the sender's number), never sent to someone else.
 */

const answerSchema = z.object({
  patientIds: z.array(z.string()),
  looksLikeLabResult: z.boolean(),
});

const PROMPT = `Ce PDF a été envoyé à un cabinet médical sur WhatsApp. Lis-le et réponds en JSON :
- patientIds : les identifiants patient écrits sur la ligne « Identifiant patient » (ex. "P01"), exactement comme écrits. Liste vide si aucun n'est lisible. N'invente jamais un identifiant.
- looksLikeLabResult : true seulement si le document est un résultat d'analyse ou un bilan biologique.`;

let client: GoogleGenAI | undefined;

export const canReadScans = () => Boolean(env.GEMINI_API_KEY);

export async function readScannedBilan(pdf: Buffer): Promise<BilanReading> {
  client ??= new GoogleGenAI({ apiKey: requireEnv('GEMINI_API_KEY') });
  const response = await client.models.generateContent({
    model: env.GEMINI_MODEL,
    contents: [
      {
        role: 'user',
        parts: [{ inlineData: { mimeType: 'application/pdf', data: pdf.toString('base64') } }, { text: PROMPT }],
      },
    ],
    config: {
      temperature: 0,
      responseMimeType: 'application/json',
      responseJsonSchema: {
        type: 'object',
        properties: {
          patientIds: { type: 'array', items: { type: 'string' } },
          looksLikeLabResult: { type: 'boolean' },
        },
        required: ['patientIds', 'looksLikeLabResult'],
      },
    },
  });
  const answer = answerSchema.parse(JSON.parse(response.text ?? '{}'));
  const ids = answer.patientIds.map((id) => id.trim().toUpperCase()).filter((id) => /^[A-Z]{1,3}\d{1,6}$/.test(id));
  return { patientIds: [...new Set(ids)], looksLikeLabResult: answer.looksLikeLabResult, source: 'ai' };
}
