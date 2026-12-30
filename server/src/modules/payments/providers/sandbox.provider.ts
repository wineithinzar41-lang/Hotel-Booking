import crypto from 'node:crypto';
import { z } from 'zod';
import { env } from '../../../config/env';
import { AppError, badRequest, serviceUnavailable, unauthorized } from '../../../lib/errors';
import { timingSafeEqual } from '../../../lib/security';
import type {
  CreatePaymentInput,
  CreatePaymentResult,
  PaymentProviderAdapter,
  RefundInput,
  RefundResult,
  WebhookEventPayload,
} from './types';

export const SIGNATURE_HEADER = 'x-payment-signature';
export const TIMESTAMP_HEADER = 'x-payment-timestamp';
const WEBHOOK_TOLERANCE_SECONDS = 300;

const webhookEventSchema = z.object({
  id: z.string().min(1).max(160),
  type: z.enum(['payment.succeeded', 'payment.failed', 'refund.succeeded', 'refund.failed']),
  paymentId: z.string().min(1).max(80),
  providerRef: z.string().min(1).max(160),
  amount: z.string().regex(/^\d+(\.\d{1,2})?$/, 'amount must be a decimal string with up to 2 decimals'),
  currency: z.string().min(3).max(3),
  occurredAt: z.string().datetime({ offset: true }),
  reason: z.string().max(300).optional(),
});

function headerValue(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) return value[0];
  return value;
}

/**
 * SANDBOX payment provider — a clearly labelled mock environment used when no
 * production payment credentials are configured. It signs and verifies webhooks
 * with real HMAC-SHA256 signatures so the exact production webhook pipeline is
 * exercised. It must never be presented to end users as a real payment.
 */
export class SandboxPaymentProvider implements PaymentProviderAdapter {
  readonly name = 'sandbox';
  readonly prismaProvider = 'SANDBOX' as const;
  readonly isSandbox = true;

  async createPayment(input: CreatePaymentInput): Promise<CreatePaymentResult> {
    if (!env.sandboxPaymentsEnabled) {
      throw serviceUnavailable('Online payments are not enabled on this deployment.', 'ONLINE_PAYMENTS_DISABLED');
    }
    const providerRef = `SBX-${crypto.randomUUID()}`;
    return {
      providerRef,
      checkoutUrl: `${env.CLIENT_URL}/sandbox-payment/${input.paymentId}`,
      metadata: { sandbox: true, providerRef },
    };
  }

  async refund(input: RefundInput): Promise<RefundResult> {
    if (!env.sandboxPaymentsEnabled) {
      throw serviceUnavailable('Online payments are not enabled on this deployment.', 'ONLINE_PAYMENTS_DISABLED');
    }
    const refundRef = `SBXRF-${crypto.randomUUID()}`;
    void input;
    return { refundRef, status: 'SUCCEEDED' };
  }

  signWebhook(payload: string, timestamp: string): string {
    return crypto.createHmac('sha256', env.PAYMENT_WEBHOOK_SECRET).update(`${timestamp}.${payload}`).digest('hex');
  }

  verifyWebhook(rawBody: Buffer | string, headers: Record<string, string | string[] | undefined>): WebhookEventPayload {
    const payload = typeof rawBody === 'string' ? rawBody : rawBody.toString('utf8');
    const signature = headerValue(headers[SIGNATURE_HEADER]);
    const timestamp = headerValue(headers[TIMESTAMP_HEADER]);
    if (!signature || !timestamp) {
      throw unauthorized('Missing payment webhook signature', 'INVALID_WEBHOOK_SIGNATURE');
    }
    const tsNumber = Number(timestamp);
    if (!Number.isFinite(tsNumber)) throw unauthorized('Invalid webhook timestamp', 'INVALID_WEBHOOK_SIGNATURE');
    const ageSeconds = Math.abs(Math.floor(Date.now() / 1000) - tsNumber);
    if (ageSeconds > WEBHOOK_TOLERANCE_SECONDS) {
      throw unauthorized('Webhook timestamp is outside the allowed tolerance', 'WEBHOOK_TIMESTAMP_EXPIRED');
    }
    const expected = this.signWebhook(payload, timestamp);
    if (!timingSafeEqual(expected, signature)) {
      throw unauthorized('Invalid payment webhook signature', 'INVALID_WEBHOOK_SIGNATURE');
    }
    let json: unknown;
    try {
      json = JSON.parse(payload);
    } catch {
      throw badRequest('Webhook body is not valid JSON', undefined, 'INVALID_WEBHOOK_PAYLOAD');
    }
    const parsed = webhookEventSchema.safeParse(json);
    if (!parsed.success) {
      throw new AppError(400, 'INVALID_WEBHOOK_PAYLOAD', 'Webhook payload is invalid', parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })));
    }
    return parsed.data;
  }
}

export const sandboxPaymentProvider = new SandboxPaymentProvider();
