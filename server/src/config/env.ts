import path from 'node:path';
import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const rawSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  CLIENT_URL: z.string().default('http://localhost:5173'),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  COOKIE_SAME_SITE: z.enum(['lax', 'strict', 'none']).default('lax'),
  COOKIE_DOMAIN: z.string().optional(),
  JWT_ACCESS_SECRET: z.string().min(16).default('luxestay-dev-access-secret-change-me'),
  ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().positive().default(900),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(7),
  HOTEL_TIMEZONE: z.string().default('Asia/Yangon'),
  PAYMENT_PROVIDER: z.enum(['sandbox']).default('sandbox'),
  PAYMENT_WEBHOOK_SECRET: z.string().min(8).default('luxestay-dev-webhook-secret-change-me'),
  SANDBOX_PAYMENTS_ENABLED: z.string().optional(),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().optional(),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  MAIL_FROM: z.string().default('LuxeStay <no-reply@luxestay.local>'),
  CLOUDINARY_CLOUD_NAME: z.string().optional(),
  CLOUDINARY_API_KEY: z.string().optional(),
  CLOUDINARY_API_SECRET: z.string().optional(),
  SEED_OWNER_EMAIL: z.string().default('owner@luxestay.com'),
  SEED_OWNER_PASSWORD: z.string().default('Owner@12345'),
  SEED_STAFF_PASSWORD: z.string().default('Staff@12345'),
  SEED_CUSTOMER_PASSWORD: z.string().default('Guest@12345'),
});

const parsed = rawSchema.safeParse(process.env);
if (!parsed.success) {
  const issues = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
  throw new Error(`Invalid environment configuration: ${issues}`);
}
const raw = parsed.data;

if (raw.NODE_ENV === 'production') {
  const insecureDefaults = [
    ['JWT_ACCESS_SECRET', 'luxestay-dev-access-secret-change-me'],
    ['PAYMENT_WEBHOOK_SECRET', 'luxestay-dev-webhook-secret-change-me'],
  ] as const;
  for (const [key, value] of insecureDefaults) {
    if (raw[key] === value) {
      throw new Error(`Refusing to start in production with the default ${key}. Set a strong secret.`);
    }
  }
}

export const env = {
  ...raw,
  isProd: raw.NODE_ENV === 'production',
  isTest: raw.NODE_ENV === 'test',
  isDev: raw.NODE_ENV === 'development',
  sandboxPaymentsEnabled:
    raw.SANDBOX_PAYMENTS_ENABLED === 'true' || (raw.SANDBOX_PAYMENTS_ENABLED !== 'false' && raw.NODE_ENV !== 'production'),
  cloudinaryEnabled: Boolean(raw.CLOUDINARY_CLOUD_NAME && raw.CLOUDINARY_API_KEY && raw.CLOUDINARY_API_SECRET),
  mailerEnabled: Boolean(raw.SMTP_HOST && raw.SMTP_PORT),
  refreshTokenTtlMs: raw.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000,
  accessTokenTtlSeconds: raw.ACCESS_TOKEN_TTL_SECONDS,
};

export const allowedOrigins: string[] = raw.NODE_ENV === 'production'
  ? [raw.CLIENT_URL]
  : Array.from(new Set([raw.CLIENT_URL, 'http://localhost:5173', 'http://127.0.0.1:5173', 'http://localhost:4173']));
