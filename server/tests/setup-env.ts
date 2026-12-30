import { afterAll } from 'vitest';

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? 'postgresql://postgres:postgres@127.0.0.1:55433/luxestay_test?schema=public';
process.env.JWT_ACCESS_SECRET = process.env.JWT_ACCESS_SECRET ?? 'test-access-secret-0123456789abcdef';
process.env.PAYMENT_WEBHOOK_SECRET = process.env.PAYMENT_WEBHOOK_SECRET ?? 'test-webhook-secret-0123456789abcdef';
process.env.CLIENT_URL = 'http://localhost:5173';
process.env.HOTEL_TIMEZONE = 'Asia/Yangon';
process.env.SANDBOX_PAYMENTS_ENABLED = 'true';
process.env.PAYMENT_PROVIDER = 'sandbox';
process.env.ACCESS_TOKEN_TTL_SECONDS = '900';

afterAll(async () => {
  const { prisma } = await import('../src/lib/prisma');
  await prisma.$disconnect();
});
