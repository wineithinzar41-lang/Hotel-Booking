import type { z } from 'zod';
import { asyncHandler, ok } from '../../lib/http';
import { authenticate, requirePermission } from '../../middleware/auth';
import { getValidatedQuery, validate } from '../../middleware/validate';
import * as paymentsService from './payments.service';
import { adminPaymentsQuerySchema, paymentIdParamSchema, recordPaymentSchema, refundPaymentSchema } from './payments.schemas';

type AdminPaymentsQuery = z.infer<typeof adminPaymentsQuerySchema>;

export const list = [
  authenticate,
  requirePermission('payments.view'),
  validate(adminPaymentsQuerySchema, 'query'),
  asyncHandler(async (req, res) => {
    const result = await paymentsService.listAdminPayments(getValidatedQuery<AdminPaymentsQuery>(req));
    ok(res, result.items, result.meta);
  }),
];

export const getOne = [
  authenticate,
  requirePermission('payments.view'),
  validate(paymentIdParamSchema, 'params'),
  asyncHandler(async (req, res) => ok(res, await paymentsService.getPaymentForAuth(req.params.id, req.auth!))),
];

export const record = [
  authenticate,
  requirePermission('payments.manage'),
  validate(paymentIdParamSchema, 'params'),
  validate(recordPaymentSchema),
  asyncHandler(async (req, res) => ok(res, await paymentsService.recordManualPayment(req.params.id, req.body, req))),
];

export const refund = [
  authenticate,
  requirePermission('payments.manage'),
  validate(paymentIdParamSchema, 'params'),
  validate(refundPaymentSchema),
  asyncHandler(async (req, res) => ok(res, await paymentsService.refundPayment(req.params.id, req.body, req))),
];
