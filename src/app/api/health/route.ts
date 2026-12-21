import { prisma } from '~/server/config/prisma';
import { route } from '~/server/http/route';

/** Liveness + database check (Docker HEALTHCHECK, uptime monitors). */
export const GET = route({}, async () => {
  await prisma.$queryRaw`SELECT 1`;
  return { status: 'ok' };
});
