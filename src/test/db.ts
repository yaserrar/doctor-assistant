import { prisma } from '~/server/config/prisma';

/** Refuses to wipe anything but a database whose name ends in _test. */
function assertTestDatabase() {
  const name = new URL(process.env.DATABASE_URL ?? '').pathname.slice(1);
  if (!name.endsWith('_test')) throw new Error(`Refusing to reset "${name}": tests only run on a *_test database`);
}

export async function resetDatabase() {
  assertTestDatabase();
  await prisma.$executeRawUnsafe(
    'TRUNCATE dispatches, attachments, messages, conversations, prescriptions, patients, settings RESTART IDENTITY CASCADE',
  );
}
