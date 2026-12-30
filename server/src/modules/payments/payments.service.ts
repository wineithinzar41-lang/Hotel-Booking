import crypto from 'node:crypto';
import { Prisma, type PaymentStatus } from '@prisma/client';
import type { Request } from 'express';
import { env } from '../../config/env';
import { prisma } from '../../lib/prisma';
import { AppError, badRequest, conflict, forbidden, notFound, serviceUnavailable } from '../../lib/errors';
import { addDays, parseDateOnly } from '../../lib/dates';
import { Decimal, money, round2 } from '../../lib/money';
import { paginationMeta } from '../../lib/http';
import { writeAuditLog } from '../../lib/audit';
import { notifyStaff, notifyUser } from '../../lib/notifications';
import type { RequestAuth } from '../../types/express';
import { paymentDetailInclude, serializePayment, type PaymentWithRelations } from '../bookings/booking.serializer';
import { getConfiguredOnlineProvider, getPaymentProvider } from './providers';
import type { WebhookEventPayload } from './providers/types';
import type { AdminPaymentsQuery, RecordPaymentInput, RefundPaymentInput } from './payments.schemas';

const CAPTURED_STATUSES: PaymentStatus[] = ['PAID', 'PARTIALLY_REFUNDED', 'REFUNDED'];

/**
 * Creates a hosted checkout session for a PENDING online payment.
 * Safe to call inside a transaction (pass `tx`) or standalone. Provider failures
 * are persisted on the payment as FAILED rather than thrown.
 */
export async function initializeOnlinePayment(
  paymentId: string,
  client: Prisma.TransactionClient = prisma,
): Promise<{ checkoutUrl: string | null; status: PaymentStatus; failureReason?: string | null }> {
  const payment = await client.payment.findUnique({
    where: { id: paymentId },
    include: { booking: { include: { customer: { select: { email: true, firstName: true, lastName: true } } } } },
  });
  if (!payment) throw notFound('Payment not found', 'PAYMENT_NOT_FOUND');
  if (payment.status !== 'PENDING') return { checkoutUrl: payment.checkoutUrl, status: payment.status };
  if (payment.checkoutUrl && payment.providerRef) return { checkoutUrl: payment.checkoutUrl, status: payment.status };

  try {
    const provider = getPaymentProvider(payment.provider);
    const session = await provider.createPayment({
      paymentId: payment.id,
      bookingId: payment.bookingId,
      bookingReference: payment.booking.reference,
      amount: payment.amount.toFixed(2),
      currency: payment.currency,
      customer: {
        email: payment.booking.customer.email,
        name: `${payment.booking.customer.firstName} ${payment.booking.customer.lastName}`.trim(),
      },
    });
    await client.payment.update({
      where: { id: payment.id },
      data: {
        providerRef: session.providerRef,
        checkoutUrl: session.checkoutUrl,
        metadata: (session.metadata ?? {}) as Prisma.InputJsonValue,
      },
    });
    await client.paymentEvent.create({
      data: {
        paymentId: payment.id,
        type: 'PAYMENT_INITIATED',
        amount: payment.amount,
        note: `Checkout session created with ${provider.name} provider${provider.isSandbox ? ' (sandbox)' : ''}`,
        data: { providerRef: session.providerRef, sandbox: provider.isSandbox },
      },
    });
    return { checkoutUrl: session.checkoutUrl, status: 'PENDING' };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Payment provider error';
    console.error('[payments] failed to initialize payment session', error);
    await client.payment.update({
      where: { id: payment.id },
      data: { status: 'FAILED', failureReason: message.slice(0, 300) },
    });
    await client.paymentEvent.create({
      data: {
        paymentId: payment.id,
        type: 'PAYMENT_FAILED',
        amount: payment.amount,
        note: `Could not start payment: ${message}`.slice(0, 300),
      },
    });
    return { checkoutUrl: null, status: 'FAILED', failureReason: message };
  }
}

async function loadPaymentDetail(paymentId: string): Promise<PaymentWithRelations> {
  const payment = await prisma.payment.findUnique({ where: { id: paymentId }, include: paymentDetailInclude });
  if (!payment) throw notFound('Payment not found', 'PAYMENT_NOT_FOUND');
  return payment;
}

/** Creates a new online payment attempt for a PENDING booking, or returns the existing checkout session. */
export async function createOnlinePaymentForBooking(bookingId: string, actor: RequestAuth) {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: { payments: { orderBy: { createdAt: 'desc' } } },
  });
  if (!booking || booking.customerId !== actor.userId) throw notFound('Booking not found', 'BOOKING_NOT_FOUND');
  if (booking.status !== 'PENDING') {
    throw conflict('Online payment can only be started for bookings awaiting payment', 'BOOKING_NOT_PAYABLE');
  }

  const latest = booking.payments[0];
  if (latest && CAPTURED_STATUSES.includes(latest.status)) {
    throw conflict('This booking has already been paid', 'BOOKING_ALREADY_PAID');
  }
  const activePending = booking.payments.find((p) => p.status === 'PENDING' && p.checkoutUrl);
  if (activePending) {
    return { payment: serializePayment(await loadPaymentDetail(activePending.id)), checkoutUrl: activePending.checkoutUrl };
  }

  const provider = getConfiguredOnlineProvider();
  if (provider.isSandbox && !env.sandboxPaymentsEnabled) {
    throw serviceUnavailable('Online payments are not enabled on this deployment.', 'ONLINE_PAYMENTS_DISABLED');
  }

  const payment = await prisma.payment.create({
    data: {
      bookingId: booking.id,
      amount: booking.totalAmount,
      currency: booking.currency,
      method: 'ONLINE',
      provider: provider.prismaProvider,
      status: 'PENDING',
      events: {
        create: [{ type: 'PAYMENT_CREATED', amount: booking.totalAmount, note: 'New online payment attempt' }],
      },
    },
  });
  await initializeOnlinePayment(payment.id);
  const detail = await loadPaymentDetail(payment.id);
  const serialized = serializePayment(detail);
  return { payment: serialized, checkoutUrl: serialized.checkoutUrl };
}

/** Front-desk / receptionist recording of a pay-at-hotel payment. */
export async function recordManualPayment(paymentId: string, input: RecordPaymentInput, req: Request) {
  const payment = await prisma.payment.findUnique({ where: { id: paymentId }, include: { booking: { select: { id: true, reference: true, status: true, customerId: true } } } });
  if (!payment) throw notFound('Payment not found', 'PAYMENT_NOT_FOUND');
  if (payment.method !== 'PAY_AT_HOTEL' || payment.provider !== 'MANUAL') {
    throw badRequest('Only pay-at-hotel payments can be recorded at the front desk', undefined, 'NOT_MANUAL_PAYMENT');
  }
  if (payment.status !== 'UNPAID') {
    throw conflict(`This payment cannot be recorded in status ${payment.status}`, 'INVALID_PAYMENT_STATE');
  }
  if (payment.booking.status === 'CANCELLED' || payment.booking.status === 'NO_SHOW') {
    throw conflict('Payments cannot be recorded for cancelled or no-show bookings', 'INVALID_BOOKING_STATE');
  }

  const actorId = req.auth!.userId;
  const methodLabels: Record<string, string> = { CASH: 'Cash', CARD_AT_HOTEL: 'Card at hotel', BANK_TRANSFER: 'Bank transfer' };
  const label = methodLabels[input.method] ?? input.method;

  await prisma.$transaction(async (tx) => {
    const updated = await tx.payment.updateMany({
      where: { id: paymentId, status: 'UNPAID' },
      data: {
        status: 'PAID',
        paidAt: new Date(),
        recordedById: actorId,
        metadata: { collectionMethod: input.method, reference: input.reference || null, note: input.note || null },
      },
    });
    if (updated.count !== 1) throw conflict('This payment was already updated by another request', 'INVALID_PAYMENT_STATE');
    await tx.paymentEvent.create({
      data: {
        paymentId,
        type: 'PAYMENT_RECORDED',
        amount: payment.amount,
        note: `${label} payment recorded at front desk${input.reference ? ` (ref: ${input.reference})` : ''}${input.note ? ` — ${input.note}` : ''}`,
        actorId,
        data: { collectionMethod: input.method, reference: input.reference || null },
      },
    });
  });

  await writeAuditLog({
    req,
    action: 'payment.record',
    resourceType: 'Payment',
    resourceId: paymentId,
    summary: `Recorded ${label.toLowerCase()} payment of ${payment.amount.toFixed(2)} ${payment.currency} for booking ${payment.booking.reference}`,
    before: { status: payment.status },
    after: { status: 'PAID', collectionMethod: input.method, reference: input.reference || null },
  });

  void notifyUser({
    userId: payment.booking.customerId,
    type: 'PAYMENT_RECEIVED',
    title: 'Payment received',
    message: `We received your payment of ${payment.amount.toFixed(2)} ${payment.currency} for booking ${payment.booking.reference}. Thank you.`,
    link: `/my-bookings/${payment.booking.id}`,
  });

  return serializePayment(await loadPaymentDetail(paymentId));
}

export async function refundPayment(paymentId: string, input: RefundPaymentInput, req: Request) {
  const payment = await prisma.payment.findUnique({
    where: { id: paymentId },
    include: { booking: { select: { id: true, reference: true, customerId: true } } },
  });
  if (!payment) throw notFound('Payment not found', 'PAYMENT_NOT_FOUND');
  if (payment.status !== 'PAID' && payment.status !== 'PARTIALLY_REFUNDED') {
    throw conflict(`Only paid or partially refunded payments can be refunded (current status: ${payment.status})`, 'INVALID_PAYMENT_STATE');
  }
  const remaining = round2(payment.amount.minus(payment.refundedAmount));
  if (remaining.lessThanOrEqualTo(0)) throw conflict('This payment has already been fully refunded', 'ALREADY_REFUNDED');

  const requested = input.amount !== undefined ? round2(input.amount) : remaining;
  if (requested.lessThanOrEqualTo(0) || requested.greaterThan(remaining)) {
    throw badRequest(`Refund amount must be between 0.01 and ${remaining.toFixed(2)}`, { refundableAmount: remaining.toFixed(2) }, 'INVALID_REFUND_AMOUNT');
  }

  let refundRef: string | null = null;
  if (payment.method === 'ONLINE') {
    if (!payment.providerRef) throw conflict('Online payment is missing a provider reference; it cannot be refunded automatically', 'REFUND_NOT_POSSIBLE');
    const provider = getPaymentProvider(payment.provider);
    const result = await provider.refund({
      paymentId: payment.id,
      providerRef: payment.providerRef,
      amount: requested.toFixed(2),
      currency: payment.currency,
      reason: input.reason || 'Refund issued by hotel',
    });
    if (result.status === 'FAILED') throw new AppError(502, 'REFUND_FAILED', 'The payment provider rejected the refund.');
    refundRef = result.refundRef;
  }

  const newRefunded = round2(payment.refundedAmount.plus(requested));
  const newStatus: PaymentStatus = newRefunded.greaterThanOrEqualTo(payment.amount) ? 'REFUNDED' : 'PARTIALLY_REFUNDED';
  const actorId = req.auth!.userId;

  await prisma.$transaction([
    prisma.payment.update({ where: { id: paymentId }, data: { refundedAmount: newRefunded, status: newStatus } }),
    prisma.paymentEvent.create({
      data: {
        paymentId,
        type: 'REFUND_ISSUED',
        amount: requested,
        note: input.reason || 'Refund issued by hotel',
        actorId,
        data: { refundRef, method: payment.method, provider: payment.provider },
      },
    }),
    prisma.booking.update({ where: { id: payment.bookingId }, data: { refundAmount: { increment: requested } } }),
  ]);

  await writeAuditLog({
    req,
    action: 'payment.refund',
    resourceType: 'Payment',
    resourceId: paymentId,
    summary: `Refunded ${requested.toFixed(2)} ${payment.currency} for booking ${payment.booking.reference}`,
    before: { status: payment.status, refundedAmount: payment.refundedAmount.toFixed(2) },
    after: { status: newStatus, refundedAmount: newRefunded.toFixed(2), refundRef, reason: input.reason || null },
  });

  void notifyUser({
    userId: payment.booking.customerId,
    type: 'PAYMENT_REFUNDED',
    title: 'Refund processed',
    message: `A refund of ${requested.toFixed(2)} ${payment.currency} has been processed for booking ${payment.booking.reference}.`,
    link: `/my-bookings/${payment.booking.id}`,
  });

  return serializePayment(await loadPaymentDetail(paymentId));
}

export async function getPaymentForAuth(paymentId: string, auth: RequestAuth) {
  const payment = await prisma.payment.findUnique({
    where: { id: paymentId },
    include: { ...paymentDetailInclude, booking: { select: { id: true, reference: true, customerId: true, status: true, roomTypeName: true, checkInDate: true, checkOutDate: true } } },
  });
  if (!payment) throw notFound('Payment not found', 'PAYMENT_NOT_FOUND');
  const isOwner = payment.booking.customerId === auth.userId;
  const canViewAsStaff = auth.userType === 'STAFF' && (auth.isOwner || auth.permissions.has('payments.view'));
  if (!isOwner && !canViewAsStaff) throw notFound('Payment not found', 'PAYMENT_NOT_FOUND');
  return {
    ...serializePayment(payment),
    booking: {
      id: payment.booking.id,
      reference: payment.booking.reference,
      status: payment.booking.status,
      roomTypeName: payment.booking.roomTypeName,
      checkInDate: payment.booking.checkInDate,
      checkOutDate: payment.booking.checkOutDate,
    },
  };
}

export async function listAdminPayments(query: AdminPaymentsQuery) {
  const where: Prisma.PaymentWhereInput = {
    ...(query.status ? { status: query.status } : {}),
    ...(query.method ? { method: query.method } : {}),
    ...(query.from || query.to
      ? {
          createdAt: {
            ...(query.from ? { gte: parseDateOnly(query.from) } : {}),
            ...(query.to ? { lt: addDays(parseDateOnly(query.to), 1) } : {}),
          },
        }
      : {}),
    ...(query.search
      ? {
          OR: [
            { providerRef: { contains: query.search, mode: 'insensitive' } },
            { booking: { reference: { contains: query.search, mode: 'insensitive' } } },
            { booking: { guest: { is: { OR: [{ firstName: { contains: query.search, mode: 'insensitive' } }, { lastName: { contains: query.search, mode: 'insensitive' } }, { email: { contains: query.search, mode: 'insensitive' } }] } } } },
            { booking: { customer: { is: { OR: [{ firstName: { contains: query.search, mode: 'insensitive' } }, { lastName: { contains: query.search, mode: 'insensitive' } }, { email: { contains: query.search, mode: 'insensitive' } }] } } } },
          ],
        }
      : {}),
  };
  const skip = (query.page - 1) * query.limit;
  const [payments, total] = await prisma.$transaction([
    prisma.payment.findMany({
      where,
      include: {
        ...paymentDetailInclude,
        booking: { select: { id: true, reference: true, status: true, roomTypeName: true, customer: { select: { id: true, firstName: true, lastName: true, email: true } } } },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: query.limit,
    }),
    prisma.payment.count({ where }),
  ]);
  return {
    items: payments.map((payment) => ({
      ...serializePayment(payment),
      booking: {
        id: payment.booking.id,
        reference: payment.booking.reference,
        status: payment.booking.status,
        roomTypeName: payment.booking.roomTypeName,
        customer: payment.booking.customer,
      },
    })),
    meta: paginationMeta(query.page, query.limit, total),
  };
}

interface WebhookOutcome {
  paymentId: string;
  changed: boolean;
  notification?: { customerId: string; type: string; title: string; message: string; link: string; staff?: boolean };
}

/**
 * Verifies and processes an incoming provider webhook.
 * Signature is verified on the raw body before any parsing. Events are idempotent
 * via the WebhookEvent table (provider event id is the primary key).
 */
export async function handleWebhook(rawBody: Buffer, headers: Record<string, string | string[] | undefined>) {
  const provider = getConfiguredOnlineProvider();
  const event = provider.verifyWebhook(rawBody, headers);
  const result = await processWebhookEvent(provider.name, event);
  return { received: true as const, ...result };
}

export async function processWebhookEvent(providerName: string, event: WebhookEventPayload): Promise<{ duplicate: boolean; paymentId: string }> {
  const existing = await prisma.webhookEvent.findUnique({ where: { id: event.id } });
  if (existing) return { duplicate: true, paymentId: event.paymentId };

  let outcome: WebhookOutcome;
  try {
    outcome = await prisma.$transaction(
      async (tx) => {
        await tx.webhookEvent.create({
          data: { id: event.id, provider: providerName, type: event.type, paymentId: event.paymentId, payload: event as unknown as Prisma.InputJsonValue },
        });
        const payment = await tx.payment.findUnique({
          where: { id: event.paymentId },
          include: { booking: { select: { id: true, reference: true, status: true, customerId: true } } },
        });
        if (!payment) throw notFound('Payment not found', 'PAYMENT_NOT_FOUND');
        if (payment.providerRef && payment.providerRef !== event.providerRef) {
          throw badRequest('Provider reference does not match the payment', undefined, 'INVALID_PROVIDER_REF');
        }

        if (event.type === 'payment.succeeded') {
          if (CAPTURED_STATUSES.includes(payment.status)) {
            return { paymentId: payment.id, changed: false };
          }
          if (new Decimal(event.amount).comparedTo(payment.amount) !== 0) {
            throw badRequest('Webhook amount does not match the payment amount', undefined, 'AMOUNT_MISMATCH');
          }
          if (payment.currency !== event.currency) {
            throw badRequest('Webhook currency does not match the payment currency', undefined, 'CURRENCY_MISMATCH');
          }
          const occurredAt = new Date(event.occurredAt);
          const link = `/my-bookings/${payment.booking.id}`;
          if (payment.booking.status === 'CANCELLED') {
            await tx.payment.update({
              where: { id: payment.id },
              data: { status: 'REFUNDED', paidAt: occurredAt, providerRef: event.providerRef, failureReason: null, refundedAmount: payment.amount },
            });
            await tx.paymentEvent.createMany({
              data: [
                { paymentId: payment.id, type: 'PAYMENT_SUCCEEDED', amount: payment.amount, note: 'Payment confirmed by provider webhook', data: { eventId: event.id, provider: providerName } },
                { paymentId: payment.id, type: 'REFUND_ISSUED', amount: payment.amount, note: 'Automatic refund: payment completed after the booking was cancelled', data: { eventId: event.id, automatic: true } },
              ],
            });
            await tx.booking.update({ where: { id: payment.booking.id }, data: { refundAmount: { increment: payment.amount } } });
            return {
              paymentId: payment.id,
              changed: true,
              notification: {
                customerId: payment.booking.customerId,
                type: 'PAYMENT_REFUNDED',
                title: 'Payment refunded',
                message: `A payment of ${money(payment.amount)} ${payment.currency} arrived after booking ${payment.booking.reference} was cancelled and has been refunded automatically.`,
                link,
              },
            };
          }
          await tx.payment.update({
            where: { id: payment.id },
            data: { status: 'PAID', paidAt: occurredAt, providerRef: event.providerRef, failureReason: null },
          });
          await tx.paymentEvent.create({
            data: { paymentId: payment.id, type: 'PAYMENT_SUCCEEDED', amount: payment.amount, note: 'Payment confirmed by provider webhook', data: { eventId: event.id, provider: providerName } },
          });
          const bookingConfirmed = payment.booking.status === 'PENDING';
          if (bookingConfirmed) {
            await tx.booking.update({ where: { id: payment.booking.id }, data: { status: 'CONFIRMED' } });
          }
          return {
            paymentId: payment.id,
            changed: true,
            notification: {
              customerId: payment.booking.customerId,
              type: 'PAYMENT_RECEIVED',
              title: bookingConfirmed ? 'Payment received — booking confirmed' : 'Payment received',
              message: bookingConfirmed
                ? `We received ${money(payment.amount)} ${payment.currency} for booking ${payment.booking.reference}. Your stay is now confirmed.`
                : `We received ${money(payment.amount)} ${payment.currency} for booking ${payment.booking.reference}.`,
              link,
              staff: true,
            },
          };
        }

        if (event.type === 'payment.failed') {
          if (payment.status !== 'PENDING') return { paymentId: payment.id, changed: false };
          const reason = event.reason ?? 'Payment was declined by the provider';
          await tx.payment.update({ where: { id: payment.id }, data: { status: 'FAILED', failureReason: reason.slice(0, 300), providerRef: event.providerRef } });
          await tx.paymentEvent.create({
            data: { paymentId: payment.id, type: 'PAYMENT_FAILED', amount: payment.amount, note: reason.slice(0, 300), data: { eventId: event.id, provider: providerName } },
          });
          return {
            paymentId: payment.id,
            changed: true,
            notification: {
              customerId: payment.booking.customerId,
              type: 'PAYMENT_FAILED',
              title: 'Payment failed',
              message: `Your payment for booking ${payment.booking.reference} was not successful. You can retry the payment from your booking.`,
              link: `/my-bookings/${payment.booking.id}`,
            },
          };
        }

        await tx.paymentEvent.create({
          data: {
            paymentId: payment.id,
            type: event.type === 'refund.succeeded' ? 'REFUND_CONFIRMED' : 'REFUND_FAILED',
            amount: event.amount,
            note: `Provider webhook: ${event.type}`,
            data: { eventId: event.id, provider: providerName },
          },
        });
        return { paymentId: payment.id, changed: false };
      },
      { timeout: 15_000 },
    );
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      const meta = error.meta as { modelName?: string; target?: string[] | string } | undefined;
      const target = Array.isArray(meta?.target) ? meta.target.join(',') : String(meta?.target ?? '');
      if (meta?.modelName === 'WebhookEvent' || target.includes('WebhookEvent')) {
        return { duplicate: true, paymentId: event.paymentId };
      }
    }
    throw error;
  }

  if (outcome.changed) {
    const action = event.type === 'payment.succeeded' ? 'payment.succeeded' : 'payment.failed';
    await writeAuditLog({
      action,
      resourceType: 'Payment',
      resourceId: outcome.paymentId,
      summary: `Provider webhook ${event.type} processed for payment ${outcome.paymentId}`,
      after: { eventId: event.id, type: event.type, amount: event.amount, currency: event.currency, provider: providerName },
    });
  }
  if (outcome.notification) {
    const n = outcome.notification;
    void notifyUser({ userId: n.customerId, type: n.type, title: n.title, message: n.message, link: n.link });
    if (n.staff) {
      void notifyStaff({ type: 'PAYMENT_RECEIVED', title: 'Online payment received', message: n.message, link: '/admin/payments' });
    }
  }

  return { duplicate: false, paymentId: outcome.paymentId };
}

/**
 * Sandbox-only helper used by the labelled sandbox checkout page. It constructs a
 * provider-shaped event, signs it with the sandbox HMAC secret and pushes it through
 * the exact same verification + webhook processing pipeline as production events.
 */
export async function completeSandboxPayment(paymentId: string, outcome: 'success' | 'failure', actor: RequestAuth) {
  if (!env.sandboxPaymentsEnabled) throw forbidden('Sandbox payments are disabled on this deployment', 'SANDBOX_DISABLED');

  const payment = await prisma.payment.findUnique({ where: { id: paymentId }, include: { booking: { select: { customerId: true } } } });
  if (!payment) throw notFound('Payment not found', 'PAYMENT_NOT_FOUND');
  const isOwner = payment.booking.customerId === actor.userId;
  const isStaff = actor.userType === 'STAFF' && (actor.isOwner || actor.permissions.has('payments.manage'));
  if (!isOwner && !isStaff) throw notFound('Payment not found', 'PAYMENT_NOT_FOUND');
  if (payment.provider !== 'SANDBOX') throw badRequest('This payment is not a sandbox payment', undefined, 'NOT_SANDBOX_PAYMENT');
  if (payment.status !== 'PENDING') throw conflict('This payment is no longer awaiting payment', 'PAYMENT_NOT_PENDING', { status: payment.status });
  if (!payment.providerRef) throw conflict('The payment session was not initialized. Please return to your booking and try again.', 'PAYMENT_NOT_INITIALIZED');

  const provider = getPaymentProvider(payment.provider);
  const event: WebhookEventPayload = {
    id: `evt_${crypto.randomUUID()}`,
    type: outcome === 'success' ? 'payment.succeeded' : 'payment.failed',
    paymentId: payment.id,
    providerRef: payment.providerRef,
    amount: payment.amount.toFixed(2),
    currency: payment.currency,
    occurredAt: new Date().toISOString(),
    ...(outcome === 'failure' ? { reason: 'Sandbox payment simulated as declined' } : {}),
  };
  const payload = JSON.stringify(event);
  const timestamp = String(Math.floor(Date.now() / 1000));
  const signature = provider.signWebhook(payload, timestamp);
  const raw = Buffer.from(payload, 'utf8');
  const verified = provider.verifyWebhook(raw, { 'x-payment-signature': signature, 'x-payment-timestamp': timestamp });
  await processWebhookEvent(provider.name, verified);
  return serializePayment(await loadPaymentDetail(payment.id));
}
