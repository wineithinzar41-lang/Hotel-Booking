import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { ZodTypeAny } from 'zod';
import { AppError } from '../lib/errors';

type Source = 'body' | 'query' | 'params';

/**
 * Validates and coerces request input with Zod. Parsed values are written to
 * req.body / req.validatedQuery / req.validatedParams.
 */
export function validate(schema: ZodTypeAny, source: Source = 'body'): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction) => {
    const result = schema.safeParse(req[source]);
    if (!result.success) {
      return next(
        new AppError(
          422,
          'VALIDATION_ERROR',
          'Validation failed',
          result.error.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message })),
        ),
      );
    }
    if (source === 'body') req.body = result.data;
    else if (source === 'query') (req as Request & { validatedQuery?: unknown }).validatedQuery = result.data;
    else req.params = result.data as typeof req.params;
    return next();
  };
}

export function getValidatedQuery<T>(req: Request): T {
  return (req as Request & { validatedQuery: T }).validatedQuery;
}
