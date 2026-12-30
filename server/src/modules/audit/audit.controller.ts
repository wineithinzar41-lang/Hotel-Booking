import type { z } from 'zod';
import { asyncHandler, ok } from '../../lib/http';
import { authenticate, requirePermission } from '../../middleware/auth';
import { getValidatedQuery, validate } from '../../middleware/validate';
import * as auditService from './audit.service';
import { auditLogsQuerySchema } from './audit.schemas';

type AuditLogsQuery = z.infer<typeof auditLogsQuerySchema>;

export const list = [
  authenticate,
  requirePermission('audit_logs.view'),
  validate(auditLogsQuerySchema, 'query'),
  asyncHandler(async (req, res) => {
    const result = await auditService.listAuditLogs(getValidatedQuery<AuditLogsQuery>(req));
    ok(res, result.items, result.meta);
  }),
];
