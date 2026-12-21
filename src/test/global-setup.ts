import { execSync } from 'node:child_process';

/** Before the whole run: bring the test database up to date (prisma creates it if it doesn't exist). */
export default function setup() {
  execSync('npx prisma migrate deploy', {
    env: { ...process.env, DATABASE_URL: process.env.TEST_DATABASE_URL },
    stdio: 'pipe',
  });
}
