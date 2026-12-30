import crypto from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  ACCOUNTS,
  app,
  bearer,
  createBookingAs,
  createRoomTypeWithRooms,
  dateFromToday,
  loginAs,
  registerCustomer,
  request,
  uniq,
} from '../helpers';

const WEBHOOK_SECRET = process.env.PAYMENT_WEBHOOK_SECRET ?? 'test-webhook-secret-0123456789abcdef';

function signWebhook(body: string, timestamp: string, secret = WEBHOOK_SECRET): string {
  return crypto.createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex');
}

function webhookRequest(body: string, signature: string, timestamp: string) {
  return request(app)
    .post('/api/v1/payments/webhook')
    .set('Content-Type', 'application/json')
    .set('x-payment-signature', signature)
    .set('x-payment-timestamp', timestamp)
    .send(body);
}

async function createOnlineBooking(customer: Awaited<ReturnType<typeof registerCustomer>>, overrides: Record<string, unknown> = {}) {
  const roomType = await createRoomTypeWithRooms({ rooms: 1, basePrice: 100 });
  const created = await createBookingAs(customer, roomType.id, {
    checkIn: dateFromToday(10),
    checkOut: dateFromToday(12),
    paymentMethod: 'ONLINE',
    ...overrides,
  });
  expect(created.status).toBe(201);
  return { roomType, booking: created.body.data, payment: created.body.data.payments[0] };
}

describe('online payments (sandbox provider)', () => {
  it('creates a pending online payment and completes it with the sandbox outcome', async () => {
    const customer = await registerCustomer('pay');
    const { booking, payment } = await createOnlineBooking(customer);

    expect(booking.status).toBe('PENDING');
    expect(booking.paymentStatus).toBe('PENDING');
    expect(payment.provider).toBe('SANDBOX');
    expect(payment.method).toBe('ONLINE');
    expect(payment.amount).toBe('230.00');
    expect(payment.checkoutUrl).toContain(`/sandbox-payment/${payment.id}`);
    expect(payment.providerRef).toMatch(/^SBX-/);

    const pay = await request(app).post(`/api/v1/payments/bookings/${booking.id}/pay`).set(bearer(customer.token));
    expect(pay.status).toBe(200);
    expect(pay.body.data.payment.id).toBe(payment.id);
    expect(pay.body.data.checkoutUrl).toBe(payment.checkoutUrl);

    const stranger = await registerCustomer('stranger');
    expect((await request(app).get(`/api/v1/payments/${payment.id}`).set(bearer(stranger.token))).status).toBe(404);
    expect(
      (await request(app).post(`/api/v1/payments/sandbox/${payment.id}/complete`).set(bearer(stranger.token)).send({ outcome: 'success' })).status,
    ).toBe(404);

    const complete = await request(app)
      .post(`/api/v1/payments/sandbox/${payment.id}/complete`)
      .set(bearer(customer.token))
      .send({ outcome: 'success' });
    expect(complete.status).toBe(200);
    expect(complete.body.data.status).toBe('PAID');
    expect(complete.body.data.paidAt).toBeTruthy();

    const bookingAfter = await request(app).get(`/api/v1/bookings/${booking.id}`).set(bearer(customer.token));
    expect(bookingAfter.body.data.status).toBe('CONFIRMED');
    expect(bookingAfter.body.data.paymentStatus).toBe('PAID');

    const again = await request(app)
      .post(`/api/v1/payments/sandbox/${payment.id}/complete`)
      .set(bearer(customer.token))
      .send({ outcome: 'success' });
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('PAYMENT_NOT_PENDING');

    const payAgain = await request(app).post(`/api/v1/payments/bookings/${booking.id}/pay`).set(bearer(customer.token));
    expect(payAgain.status).toBe(409);
    expect(payAgain.body.error.code).toBe('BOOKING_NOT_PAYABLE');
  });

  it('marks a failed sandbox payment and allows the guest to retry with a new payment', async () => {
    const customer = await registerCustomer('retry');
    const { booking, payment } = await createOnlineBooking(customer);

    const fail = await request(app)
      .post(`/api/v1/payments/sandbox/${payment.id}/complete`)
      .set(bearer(customer.token))
      .send({ outcome: 'failure' });
    expect(fail.status).toBe(200);
    expect(fail.body.data.status).toBe('FAILED');
    expect(fail.body.data.failureReason).toBeTruthy();

    const stillPending = await request(app).get(`/api/v1/bookings/${booking.id}`).set(bearer(customer.token));
    expect(stillPending.body.data.status).toBe('PENDING');
    expect(stillPending.body.data.paymentStatus).toBe('FAILED');

    const retry = await request(app).post(`/api/v1/payments/bookings/${booking.id}/pay`).set(bearer(customer.token));
    expect(retry.status).toBe(200);
    expect(retry.body.data.payment.id).not.toBe(payment.id);
    expect(retry.body.data.payment.status).toBe('PENDING');
    expect(retry.body.data.checkoutUrl).toContain(`/sandbox-payment/${retry.body.data.payment.id}`);

    const success = await request(app)
      .post(`/api/v1/payments/sandbox/${retry.body.data.payment.id}/complete`)
      .set(bearer(customer.token))
      .send({ outcome: 'success' });
    expect(success.status).toBe(200);
    expect(success.body.data.status).toBe('PAID');

    const bookingAfter = await request(app).get(`/api/v1/bookings/${booking.id}`).set(bearer(customer.token));
    expect(bookingAfter.body.data.status).toBe('CONFIRMED');
    expect(bookingAfter.body.data.paymentStatus).toBe('PAID');
  });

  it('verifies webhook HMAC signatures, timestamps and processes events idempotently', async () => {
    const customer = await registerCustomer('hook');
    const { booking, payment } = await createOnlineBooking(customer);

    const event = {
      id: `evt_${uniq()}`,
      type: 'payment.succeeded',
      paymentId: payment.id,
      providerRef: payment.providerRef,
      amount: payment.amount,
      currency: payment.currency,
      occurredAt: new Date().toISOString(),
    };
    const body = JSON.stringify(event);
    const now = String(Math.floor(Date.now() / 1000));

    const noHeaders = await request(app).post('/api/v1/payments/webhook').set('Content-Type', 'application/json').send(body);
    expect(noHeaders.status).toBe(401);
    expect(noHeaders.body.error.code).toBe('INVALID_WEBHOOK_SIGNATURE');

    const badSignature = await webhookRequest(body, signWebhook(body, now, 'wrong-secret'), now);
    expect(badSignature.status).toBe(401);
    expect(badSignature.body.error.code).toBe('INVALID_WEBHOOK_SIGNATURE');

    const oldTimestamp = String(Math.floor(Date.now() / 1000) - 3600);
    const expired = await webhookRequest(body, signWebhook(body, oldTimestamp), oldTimestamp);
    expect(expired.status).toBe(401);
    expect(expired.body.error.code).toBe('WEBHOOK_TIMESTAMP_EXPIRED');

    const tampered = await webhookRequest(body.replace('payment.succeeded', 'payment.failed'), signWebhook(body, now), now);
    expect(tampered.status).toBe(401);

    const success = await webhookRequest(body, signWebhook(body, now), now);
    expect(success.status).toBe(200);
    expect(success.body.data).toMatchObject({ received: true, duplicate: false, paymentId: payment.id });

    const bookingAfter = await request(app).get(`/api/v1/bookings/${booking.id}`).set(bearer(customer.token));
    expect(bookingAfter.body.data.status).toBe('CONFIRMED');
    expect(bookingAfter.body.data.paymentStatus).toBe('PAID');

    const replay = await webhookRequest(body, signWebhook(body, now), now);
    expect(replay.status).toBe(200);
    expect(replay.body.data).toMatchObject({ received: true, duplicate: true, paymentId: payment.id });

    // A validly signed event with a mismatched amount must be rejected without changing the payment.
    const second = await createOnlineBooking(customer);
    const mismatchEvent = {
      id: `evt_${uniq()}`,
      type: 'payment.succeeded',
      paymentId: second.payment.id,
      providerRef: second.payment.providerRef,
      amount: '999.00',
      currency: second.payment.currency,
      occurredAt: new Date().toISOString(),
    };
    const mismatchBody = JSON.stringify(mismatchEvent);
    const mismatch = await webhookRequest(mismatchBody, signWebhook(mismatchBody, now), now);
    expect(mismatch.status).toBe(400);
    expect(mismatch.body.error.code).toBe('AMOUNT_MISMATCH');

    const secondAfter = await request(app).get(`/api/v1/bookings/${second.booking.id}`).set(bearer(customer.token));
    expect(secondAfter.body.data.status).toBe('PENDING');
    expect(secondAfter.body.data.paymentStatus).toBe('PENDING');
  });

  it('refunds paid online bookings on cancellation: full refund outside 48h, 50% fee inside 48h', async () => {
    const customer = await registerCustomer('refund');

    const full = await createOnlineBooking(customer, { checkIn: dateFromToday(10), checkOut: dateFromToday(12) });
    const fullPay = await request(app)
      .post(`/api/v1/payments/sandbox/${full.payment.id}/complete`)
      .set(bearer(customer.token))
      .send({ outcome: 'success' });
    expect(fullPay.status).toBe(200);

    const fullCancel = await request(app)
      .post(`/api/v1/bookings/${full.booking.id}/cancel`)
      .set(bearer(customer.token))
      .send({ reason: 'Plans changed' });
    expect(fullCancel.status).toBe(200);
    expect(fullCancel.body.data.status).toBe('CANCELLED');
    expect(fullCancel.body.data.totalAmount).toBe('230.00');
    expect(fullCancel.body.data.refundAmount).toBe('230.00');
    expect(fullCancel.body.data.payments[0]).toMatchObject({ status: 'REFUNDED', refundedAmount: '230.00' });

    const late = await createOnlineBooking(customer, { checkIn: dateFromToday(1), checkOut: dateFromToday(3) });
    const latePay = await request(app)
      .post(`/api/v1/payments/sandbox/${late.payment.id}/complete`)
      .set(bearer(customer.token))
      .send({ outcome: 'success' });
    expect(latePay.status).toBe(200);

    const lateCancel = await request(app)
      .post(`/api/v1/bookings/${late.booking.id}/cancel`)
      .set(bearer(customer.token))
      .send({ reason: 'Late change of plans' });
    expect(lateCancel.status).toBe(200);
    expect(lateCancel.body.data.refundAmount).toBe('115.00');
    expect(lateCancel.body.data.payments[0]).toMatchObject({ status: 'PARTIALLY_REFUNDED', refundedAmount: '115.00' });

    // Cancelling an online booking before payment releases the room and fails the pending payment.
    const roomType = await createRoomTypeWithRooms({ rooms: 1, basePrice: 100 });
    const unpaid = await createBookingAs(customer, roomType.id, {
      checkIn: dateFromToday(12),
      checkOut: dateFromToday(14),
      paymentMethod: 'ONLINE',
    });
    const unpaidCancel = await request(app).post(`/api/v1/bookings/${unpaid.body.data.id}/cancel`).set(bearer(customer.token)).send({});
    expect(unpaidCancel.status).toBe(200);
    expect(unpaidCancel.body.data.refundAmount).toBe('0.00');
    expect(unpaidCancel.body.data.payments[0].status).toBe('FAILED');

    const rebook = await createBookingAs(customer, roomType.id, { checkIn: dateFromToday(12), checkOut: dateFromToday(14) });
    expect(rebook.status).toBe(201);
  });

  it('lets finance staff list payments and process partial then full refunds', async () => {
    const accounts = await loginAs(ACCOUNTS.accounts.email, ACCOUNTS.accounts.password);
    const customer = await registerCustomer('finance');
    const { booking, payment } = await createOnlineBooking(customer);

    const complete = await request(app)
      .post(`/api/v1/payments/sandbox/${payment.id}/complete`)
      .set(bearer(customer.token))
      .send({ outcome: 'success' });
    expect(complete.status).toBe(200);

    const list = await request(app).get('/api/v1/admin/payments').query({ search: booking.reference }).set(bearer(accounts.token));
    expect(list.status).toBe(200);
    expect(list.body.data).toHaveLength(1);
    expect(list.body.data[0]).toMatchObject({ id: payment.id, status: 'PAID', booking: { reference: booking.reference } });

    const partial = await request(app)
      .post(`/api/v1/admin/payments/${payment.id}/refund`)
      .set(bearer(accounts.token))
      .send({ amount: 50, reason: 'Service recovery' });
    expect(partial.status).toBe(200);
    expect(partial.body.data).toMatchObject({ status: 'PARTIALLY_REFUNDED', refundedAmount: '50.00', refundableAmount: '180.00' });

    const tooMuch = await request(app)
      .post(`/api/v1/admin/payments/${payment.id}/refund`)
      .set(bearer(accounts.token))
      .send({ amount: 500 });
    expect(tooMuch.status).toBe(400);
    expect(tooMuch.body.error.code).toBe('INVALID_REFUND_AMOUNT');

    const rest = await request(app)
      .post(`/api/v1/admin/payments/${payment.id}/refund`)
      .set(bearer(accounts.token))
      .send({ reason: 'Remaining balance refunded' });
    expect(rest.status).toBe(200);
    expect(rest.body.data).toMatchObject({ status: 'REFUNDED', refundedAmount: '230.00', refundableAmount: '0.00' });

    const afterFull = await request(app)
      .post(`/api/v1/admin/payments/${payment.id}/refund`)
      .set(bearer(accounts.token))
      .send({ amount: 1 });
    expect(afterFull.status).toBe(409);
    expect(afterFull.body.error.code).toBe('INVALID_PAYMENT_STATE');

    const reception = await loginAs(ACCOUNTS.reception.email, ACCOUNTS.reception.password);
    const manualRecordOnOnline = await request(app)
      .post(`/api/v1/admin/payments/${payment.id}/record`)
      .set(bearer(reception.token))
      .send({ method: 'CASH' });
    expect(manualRecordOnOnline.status).toBe(400);
    expect(manualRecordOnOnline.body.error.code).toBe('NOT_MANUAL_PAYMENT');

    const guest = await registerCustomer('nopayperm');
    const denied = await request(app).get('/api/v1/admin/payments').set(bearer(guest.token));
    expect(denied.status).toBe(403);
  });
});
