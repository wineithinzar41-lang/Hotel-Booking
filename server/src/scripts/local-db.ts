import path from 'node:path';
import { startEmbeddedPostgres } from './embedded-db';

async function main() {
  const port = Number(process.env.LOCAL_DB_PORT ?? 55432);
  const database = process.env.LOCAL_DB_NAME ?? 'luxestay';
  const databaseDir = process.env.LOCAL_DB_DIR ?? path.resolve(process.cwd(), '.pgdata');

  console.log(`[local-db] starting embedded PostgreSQL on port ${port} (data: ${databaseDir})...`);
  const handle = await startEmbeddedPostgres({ databaseDir, port, database, persistent: true });
  console.log(`[local-db] ready: ${handle.url}`);
  console.log('[local-db] use this as DATABASE_URL in server/.env, then run: npm run db:deploy && npm run db:seed');
  console.log('[local-db] press Ctrl+C to stop');

  let stopping = false;
  const shutdown = async () => {
    if (stopping) return;
    stopping = true;
    console.log('\n[local-db] stopping...');
    await handle.stop();
    process.exit(0);
  };
  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());
}

main().catch((error) => {
  console.error('[local-db] failed to start', error);
  process.exit(1);
});
