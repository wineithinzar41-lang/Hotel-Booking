import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { Prisma } from '@prisma/client';
import { ZodError } from 'zod';
import { AppError } from './errors';
import { env } from '../config/env';

export type AsyncRequestHandler = (req: Request, res: Response, next: NextFunction) => Promise<unknown>;

export const asyncHandler = (fn: AsyncRequestHandler): RequestHandler => {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
};

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export const ok = <T>(res: Response, data: T, meta?: PaginationMeta | Record<string, unknown>) => {
  return res.status(200).json({ success: true, data, ...(meta ? { meta } : {}) });
};

export const created = <T>(res: Response, data: T) => {
  return res.status(201).json({ success: true, data });
};

export const noContent = (res: Response) => res.status(204).send();

export const parsePagination = (query: Record<string, unknown>, defaults = { page: 1, limit: 20 }) => {
  const page = Math.max(1, Number.parseInt(String(query.page ?? defaults.page), 10) || defaults.page);
  const rawLimit = Number.parseInt(String(query.limit ?? defaults.limit), 10) || defaults.limit;
  const limit = Math.min(100, Math.max(1, rawLimit));
  return { page, limit, skip: (page - 1) * limit };
};

export const paginationMeta = (page: number, limit: number, total: number): PaginationMeta => ({
  page,
  limit,
  total,
  totalPages: Math.max(1, Math.ceil(total / limit)),
});

export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction) {
  if (res.headersSent) return;

  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      success: false,
      error: { code: err.code, message: err.message, ...(err.details !== undefined ? { details: err.details } : {}) },
    });
    return;
  }

  if (err instanceof ZodError) {
    res.status(422).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Validation failed',
        details: err.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message })),
      },
    });
    return;
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    const databaseError = String((err.meta as Record<string, unknown> | undefined)?.database_error ?? err.message);
    if (databaseError.includes('booking_room_no_overlap') || err.code === 'P2004' && databaseError.includes('overlap')) {
      res.status(409).json({
        success: false,
        error: { code: 'ROOM_UNAVAILABLE', message: 'The selected room is no longer available for these dates' },
      });
      return;
    }
    if (err.code === 'P2002') {
      const target = (err.meta?.target as string[] | string | undefined) ?? 'field';
      res.status(409).json({
        success: false,
        error: { code: 'DUPLICATE', message: 'A record with this value already exists', details: { target } },
      });
      return;
    }
    if (err.code === 'P2025') {
      res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Resource not found' } });
      return;
    }
    if (err.code === 'P2003') {
      res.status(409).json({
        success: false,
        error: { code: 'RELATION_CONFLICT', message: 'This record is referenced by other records and cannot be modified' },
      });
      return;
    }
    if (err.code === 'P2034') {
      res.status(409).json({
        success: false,
        error: { code: 'CONCURRENT_UPDATE', message: 'The request conflicted with another update. Please retry.' },
      });
      return;
    }
  }

  const maybeBodyParserError = err as { type?: string; status?: number };
  if (maybeBodyParserError?.type === 'entity.parse.failed') {
    res.status(400).json({ success: false, error: { code: 'INVALID_JSON', message: 'Request body is not valid JSON' } });
    return;
  }
  if (maybeBodyParserError?.type === 'entity.too.large') {
    res.status(413).json({ success: false, error: { code: 'PAYLOAD_TOO_LARGE', message: 'Request payload is too large' } });
    return;
  }

  if (err instanceof Error && err.name === 'MulterError') {
    res.status(400).json({ success: false, error: { code: 'UPLOAD_ERROR', message: err.message } });
    return;
  }

  console.error(`[error] ${req.method} ${req.originalUrl}`, err);
  res.status(500).json({
    success: false,
    error: {
      code: 'INTERNAL_ERROR',
      message: 'An unexpected error occurred',
      ...(env.isDev && err instanceof Error ? { details: err.message } : {}),
    },
  });
}

export function notFoundHandler(req: Request, res: Response) {
  res.status(404).json({
    success: false,
    error: { code: 'ROUTE_NOT_FOUND', message: `Route ${req.method} ${req.originalUrl} not found` },
  });
}
