import 'server-only';
import { z } from 'zod';

/** Empty strings (e.g. `KEY=` in .env) count as unset. */
const emptyAsUnset = (v: unknown) => (v === '' ? undefined : v);
const optional = z.preprocess(emptyAsUnset, z.string().optional());
const withDefault = (value: string) => z.preprocess(emptyAsUnset, z.string().default(value));

/**
 * Every environment variable the server reads, validated once at startup. Import `env`, not `process.env`.
 *
 * WhatsApp and Gemini values are optional here so that build, lint and tests run without secrets; the code that
 * uses them calls `requireEnv()` and fails with a clear message when one is missing.
 */
const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  APP_URL: z.url().default('http://localhost:3001'),
  LOG_LEVEL: z.string().optional(),

  // The doctor's WhatsApp number (WhatsApp Cloud API). Changing the number = changing these values and restarting.
  WHATSAPP_PHONE_NUMBER_ID: optional,
  WHATSAPP_ACCESS_TOKEN: optional,
  WHATSAPP_VERIFY_TOKEN: optional,
  WHATSAPP_APP_SECRET: optional,
  WHATSAPP_GRAPH_VERSION: withDefault('v25.0'),

  // Back-office login (/login, session checked in src/proxy.ts)
  BACKOFFICE_USER: optional,
  BACKOFFICE_PASSWORD: optional,
  BACKOFFICE_SESSION_SECRET: optional,

  // Initial import only (npm run db:seed): folder holding cabinet.yaml (patients, authorised prescriptions) and ordonnances/ (the PDFs)
  CONFIG_DIR: withDefault('config'),

  // Optional: reads the patient id of a scanned bilan (a PDF with no text). Without a key, such a bilan is
  // answered "unreadable" and left for the cabinet to check.
  GEMINI_API_KEY: optional,
  GEMINI_MODEL: withDefault('gemini-2.5-flash'),
});

export const env = envSchema.parse(process.env);

/** Variables that are optional at startup but required by the feature that reads them. */
export type SecretKey =
  | 'WHATSAPP_PHONE_NUMBER_ID'
  | 'WHATSAPP_ACCESS_TOKEN'
  | 'WHATSAPP_VERIFY_TOKEN'
  | 'WHATSAPP_APP_SECRET'
  | 'GEMINI_API_KEY'
  | 'BACKOFFICE_USER'
  | 'BACKOFFICE_PASSWORD'
  | 'BACKOFFICE_SESSION_SECRET';

/** Returns the value of a secret variable, or throws naming the missing variable. */
export function requireEnv(key: SecretKey): string {
  const value = env[key];
  if (!value) throw new Error(`${key} is not set: add it to .env (see .env.example)`);
  return value;
}
