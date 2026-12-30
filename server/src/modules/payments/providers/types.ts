import type { PaymentProvider } from '@prisma/client';

export interface CreatePaymentInput {
  paymentId: string;
  bookingId: string;
  bookingReference: string;
  amount: string;
  currency: string;
  customer: { email: string; name: string };
}

export interface CreatePaymentResult {
  providerRef: string;
  checkoutUrl: string;
  metadata?: Record<string, unknown>;
}

export interface RefundInput {
  paymentId: string;
  providerRef: string;
  amount: string;
  currency: string;
  reason?: string;
}

export interface RefundResult {
  refundRef: string;
  status: 'SUCCEEDED' | 'PENDING' | 'FAILED';
}

export type WebhookEventType = 'payment.succeeded' | 'payment.failed' | 'refund.succeeded' | 'refund.failed';

export interface WebhookEventPayload {
  id: string;
  type: WebhookEventType;
  paymentId: string;
  providerRef: string;
  amount: string;
  currency: string;
  occurredAt: string;
  reason?: string;
}

/**
 * Payment provider adapter contract.
 *
 * A production integration (e.g. Stripe / PayPal / 2C2P) implements this same
 * interface: createPayment returns a hosted checkout URL, refund calls the
 * provider refund API, and verifyWebhook validates the provider signature on
 * the raw request body. See docs/payment-integration.md.
 */
export interface PaymentProviderAdapter {
  readonly name: string;
  readonly prismaProvider: PaymentProvider;
  readonly isSandbox: boolean;
  createPayment(input: CreatePaymentInput): Promise<CreatePaymentResult>;
  refund(input: RefundInput): Promise<RefundResult>;
  verifyWebhook(rawBody: Buffer | string, headers: Record<string, string | string[] | undefined>): WebhookEventPayload;
  signWebhook(payload: string, timestamp: string): string;
}
