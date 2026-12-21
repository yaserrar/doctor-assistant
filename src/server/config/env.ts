import 'server-only';
import { z } from 'zod';

/** Every environment variable the server reads, validated once at startup. Import `env`, not `process.env`. */
const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  APP_URL: z.url().default('http://localhost:3000'),
  LOG_LEVEL: z.string().optional(),
});

export const env = envSchema.parse(process.env);
