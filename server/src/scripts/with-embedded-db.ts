import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { startEmbeddedPostgres } from './embedded-db';

/**
 * Dev utility: starts the embedded PostgreSQL, runs a shell command with
 * DATABASE_URL pointing to it, then stops PostgreSQL.
 *
 * Usage: tsx src/scripts/with-embedded-db.ts "npx prisma migrate deploy"
 */
async function main() {
  const command = process.argv.slice(2).join(' ');
  if (!command) {
    console.error('Usage: tsx src/scripts/with-embedded-db.ts "<command>"');
    process.exit(1);
  }
  const port = Number(process.env.LOCAL_DB_PORT ?? 55432);
  const database = process.env.LOCAL_DB_NAME ?? 'luxestay';
  const databaseDir = path.resolve(process.cwd(), '.pgdata');
  const handle = await startEmbeddedPostgres({ databaseDir, port, database, persistent: true });
  console.log(`[with-db] database ready on port ${port}`);
  const result = spawnSync(command, {
    shell: true,
    stdio: 'inherit',
    cwd: process.cwd(),
    env: { ...process.env, DATABASE_URL: handle.url },
  });
  await handle.stop();
  process.exit(result.status ?? 0);
}

main().catch((error) => {
  console.error('[with-db] failed', error);
  process.exit(1);
});
