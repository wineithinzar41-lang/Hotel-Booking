import http from 'node:http';
import app from './app';
import { env } from './config/env';
import { prisma } from './lib/prisma';
import { closeSocket, initSocket } from './lib/socket';

async function main() {
  const server = http.createServer(app);
  initSocket(server);

  server.listen(env.PORT, () => {
    console.info(`[server] LuxeStay API listening on http://localhost:${env.PORT} (${env.NODE_ENV})`);
  });

  let shuttingDown = false;
  const shutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.info(`[server] ${signal} received — shutting down gracefully`);
    closeSocket();
    server.close(() => {
      prisma
        .$disconnect()
        .catch(() => undefined)
        .finally(() => process.exit(0));
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('unhandledRejection', (reason) => {
    console.error('[server] Unhandled promise rejection', reason);
  });
  process.on('uncaughtException', (error) => {
    console.error('[server] Uncaught exception', error);
  });
}

main().catch((error) => {
  console.error('[server] Failed to start', error);
  process.exit(1);
});
