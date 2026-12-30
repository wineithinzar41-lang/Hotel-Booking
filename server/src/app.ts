import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { allowedOrigins, env } from './config/env';
import { apiLimiter } from './middleware/rateLimit';
import { asyncHandler, errorHandler, notFoundHandler, ok } from './lib/http';
import { prisma } from './lib/prisma';
import apiRoutes from './routes';

export function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) return callback(null, true);
        const isLocal = !env.isProd && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
        return callback(null, allowedOrigins.includes(origin) || isLocal);
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'x-csrf-token', 'x-payment-signature', 'x-payment-timestamp'],
    }),
  );

  // Payment webhook signature verification needs the exact raw request body.
  app.use('/api/v1/payments/webhook', express.raw({ type: '*/*', limit: '1mb' }));
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false, limit: '1mb' }));
  app.use(cookieParser());

  if (env.isDev) {
    app.use((req, res, next) => {
      const started = Date.now();
      res.on('finish', () => {
        console.info(`[http] ${req.method} ${req.originalUrl} ${res.statusCode} ${Date.now() - started}ms`);
      });
      next();
    });
  }

  app.get(
    '/api/health',
    asyncHandler(async (_req, res) => {
      try {
        await prisma.$queryRaw`SELECT 1`;
      } catch {
        res.status(503).json({
          success: false,
          error: { code: 'DATABASE_UNAVAILABLE', message: 'Database connection failed' },
        });
        return;
      }
      ok(res, {
        status: 'ok',
        service: 'luxestay-api',
        environment: env.NODE_ENV,
        timestamp: new Date().toISOString(),
        uptimeSeconds: Math.round(process.uptime()),
      });
    }),
  );

  app.use('/api/v1', apiLimiter, apiRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

const app = createApp();

export default app;
