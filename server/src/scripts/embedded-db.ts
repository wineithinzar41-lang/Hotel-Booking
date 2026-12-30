import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import EmbeddedPostgres from 'embedded-postgres';

export interface EmbeddedDbOptions {
  databaseDir: string;
  port: number;
  database: string;
  persistent?: boolean;
}

export interface EmbeddedDbHandle {
  url: string;
  stop: () => Promise<void>;
}

/**
 * Starts a real PostgreSQL server from the embedded binaries shipped with the
 * `embedded-postgres` dev dependency. Used for local development and integration
 * tests when Docker / a system PostgreSQL is not available. Production uses a
 * regular PostgreSQL server via DATABASE_URL.
 */
export async function startEmbeddedPostgres(options: EmbeddedDbOptions): Promise<EmbeddedDbHandle> {
  const persistent = options.persistent ?? false;
  const dataDir = path.resolve(options.databaseDir);
  const alreadyInitialised = fs.existsSync(path.join(dataDir, 'PG_VERSION'));

  const pg = new EmbeddedPostgres({
    databaseDir: dataDir,
    user: 'postgres',
    password: 'postgres',
    port: options.port,
    persistent,
    initdbFlags: ['--encoding=UTF8', '--locale=C'],
    onLog: () => undefined,
    onError: (error: unknown) => {
      const message = String(error);
      if (!message.includes('already exists')) console.error('[embedded-pg]', message);
    },
  });

  if (!alreadyInitialised) {
    await pg.initialise();
  }
  await pg.start();

  try {
    await pg.createDatabase(options.database);
  } catch (error) {
    if (!String(error).includes('already exists')) throw error;
  }

  const url = `postgresql://postgres:postgres@127.0.0.1:${options.port}/${options.database}?schema=public`;

  return {
    url,
    stop: async () => {
      try {
        await pg.stop();
      } catch (error) {
        console.error('[embedded-pg] stop error', error);
      }
      killOrphanedEmbeddedProcesses();
    },
  };
}

function killOrphanedEmbeddedProcesses(): void {
  if (process.platform !== 'win32') return;
  spawnSync(
    'powershell',
    [
      '-NoProfile',
      '-Command',
      "Get-CimInstance Win32_Process -Filter \"name='postgres.exe'\" | Where-Object { $_.CommandLine -like '*@embedded-postgres*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }",
    ],
    { stdio: 'ignore', windowsHide: true },
  );
}
