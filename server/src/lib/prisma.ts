import { PrismaClient } from '@prisma/client';
import { env } from '../config/env';

const globalForPrisma = globalThis as unknown as { __luxestayPrisma?: PrismaClient };

export const prisma =
  globalForPrisma.__luxestayPrisma ??
  new PrismaClient({
    log: env.isDev && !env.isTest ? ['warn', 'error'] : ['error'],
  });

if (!globalForPrisma.__luxestayPrisma) {
  globalForPrisma.__luxestayPrisma = prisma;
}
