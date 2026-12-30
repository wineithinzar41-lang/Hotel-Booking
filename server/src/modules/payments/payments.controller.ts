import { asyncHandler, ok } from '../../lib/http';
import { authenticate, requireUserType } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import * as paymentsService from './payments.service';
import { bookingIdParamSchema, paymentIdParamSchema, sandboxCompleteSchema } from './payments.schemas';

export const payForBooking = [
  authenticate,
  requireUserType('CUSTOMER'),
  validate(bookingIdParamSchema, 'params'),
  asyncHandler(async (req, res) => ok(res, await paymentsService.createOnlinePaymentForBooking(req.params.bookingId, req.auth!))),
];

export const getPayment = [
  authenticate,
  validate(paymentIdParamSchema, 'params'),
  asyncHandler(async (req, res) => ok(res, await paymentsService.getPaymentForAuth(req.params.id, req.auth!))),
];

export const completeSandbox = [
  authenticate,
  validate(paymentIdParamSchema, 'params'),
  validate(sandboxCompleteSchema),
  asyncHandler(async (req, res) => ok(res, await paymentsService.completeSandboxPayment(req.params.id, req.body.outcome, req.auth!))),
];

export const webhook = asyncHandler(async (req, res) => {
  const raw = Buffer.isBuffer(req.body)
    ? req.body
    : Buffer.from(typeof req.body === 'string' ? req.body : JSON.stringify(req.body ?? {}), 'utf8');
  const result = await paymentsService.handleWebhook(raw, req.headers);
  ok(res, result);
});
