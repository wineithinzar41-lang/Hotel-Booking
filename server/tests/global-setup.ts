import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { startEmbeddedPostgres } from '../src/scripts/embedded-db';

const TEST_DB_PORT = Number(process.env.TEST_DB_PORT ?? 55433);
const TEST_DB_NAME = 'luxestay_test';

/**
 * Starts an isolated embedded PostgreSQL instance for the test run, applies the
 * real migrations and seeds the baseline hotel/RBAC data, then tears it down.
 */
export default async function globalSetup() {
  const databaseDir = path.resolve(process.cwd(), '.pgdata-test');
  const handle = await startEmbeddedPostgres({
    databaseDir,
    port: TEST_DB_PORT,
    database: TEST_DB_NAME,
    persistent: false,
  });

  const env = { ...process.env, DATABASE_URL: handle.url, NODE_ENV: 'test' };

  const run = (command: string) => {
    const result = spawnSync(command, { shell: true, cwd: process.cwd(), env, stdio: 'pipe', encoding: 'utf8' });
    if (result.status !== 0) {
      console.error(`[tests] command failed: ${command}\n${result.stdout ?? ''}\n${result.stderr ?? ''}`);
      throw new Error(`Test setup command failed: ${command}`);
    }
  };

  try {
    run('npx prisma migrate deploy');
    run('npx tsx prisma/seed.ts');
  } catch (error) {
    await handle.stop();
    throw error;
  }

  return async () => {
    await handle.stop();
  };
}
