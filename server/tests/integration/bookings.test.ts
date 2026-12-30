import { beforeAll, describe, expect, it } from 'vitest';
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
  type Session,
} from '../helpers';

describe('booking lifecycle (customer)', () => {
  it('creates a pay-at-hotel booking with server-calculated pricing and holds the room', async () => {
    const roomType = await createRoomTypeWithRooms({ rooms: 2, basePrice: 200 });
    const customer = await registerCustomer('book');
    const res = await createBookingAs(customer, roomType.id, { checkIn: dateFromToday(20), checkOut: dateFromToday(22) });

    expect(res.status).toBe(201);
    const booking = res.body.data;
    expect(booking.reference).toMatch(/^LX-[A-Z2-9]{8}$/);
    expect(booking.status).toBe('CONFIRMED');
    expect(booking.paymentStatus).toBe('UNPAID');
    expect(booking.subtotal).toBe('400.00');
    expect(booking.taxAmount).toBe('40.00');
    expect(booking.serviceCharge).toBe('20.00');
    expect(booking.totalAmount).toBe('460.00');
    expect(booking.currency).toBe('USD');
    expect(booking.nights).toBe(2);
    expect(booking.rooms).toHaveLength(1);
    expect(booking.rooms[0].roomNumber).toBe(roomType.rooms[0].roomNumber);
    expect(booking.payments).toHaveLength(1);
    expect(booking.payments[0]).toMatchObject({ method: 'PAY_AT_HOTEL', status: 'UNPAID', amount: '460.00' });

    const availability = await request(app).get('/api/v1/rooms/availability').query({
      checkIn: dateFromToday(20),
      checkOut: dateFromToday(22),
      rooms: 1,
      roomTypeId: roomType.id,
    });
    expect(availability.status).toBe(200);
    expect(availability.body.data.results[0]).toMatchObject({ availableRooms: 1, canBook: true });

    const mine = await request(app).get('/api/v1/bookings/my').set(bearer(customer.token));
    expect(mine.status).toBe(200);
    expect(mine.body.data.some((b: { id: string }) => b.id === booking.id)).toBe(true);

    const detail = await request(app).get(`/api/v1/bookings/${booking.id}`).set(bearer(customer.token));
    expect(detail.status).toBe(200);
    expect(detail.body.data.id).toBe(booking.id);

    const stranger = await registerCustomer('other');
    const forbidden = await request(app).get(`/api/v1/bookings/${booking.id}`).set(bearer(stranger.token));
    expect(forbidden.status).toBe(404);

    const notifications = await request(app).get('/api/v1/notifications/my').set(bearer(customer.token));
    expect(notifications.status).toBe(200);
    expect(notifications.body.data.unreadCount).toBeGreaterThanOrEqual(1);
    expect(notifications.body.data.items.some((n: { type: string }) => n.type.startsWith('BOOKING'))).toBe(true);

    const firstNotification = notifications.body.data.items[0];
    const markRead = await request(app).post(`/api/v1/notifications/${firstNotification.id}/read`).set(bearer(customer.token));
    expect(markRead.status).toBe(200);
    const markAll = await request(app).post('/api/v1/notifications/read-all').set(bearer(customer.token));
    expect(markAll.status).toBe(200);
    const after = await request(app).get('/api/v1/notifications/my').query({ unread: 'true' }).set(bearer(customer.token));
    expect(after.body.data.unreadCount).toBe(0);
  });

  it('prevents overbooking, enforces capacity and validates booking input', async () => {
    const roomType = await createRoomTypeWithRooms({ rooms: 1, basePrice: 150, maxGuests: 2 });
    const c1 = await registerCustomer('c1');
    const c2 = await registerCustomer('c2');

    const first = await createBookingAs(c1, roomType.id, { checkIn: dateFromToday(30), checkOut: dateFromToday(32) });
    expect(first.status).toBe(201);

    const overlapping = await createBookingAs(c2, roomType.id, { checkIn: dateFromToday(31), checkOut: dateFromToday(33) });
    expect(overlapping.status).toBe(409);
    expect(overlapping.body.error.code).toBe('ROOMS_UNAVAILABLE');

    // Half-open interval: checking in on the previous guest's check-out day is allowed.
    const boundary = await createBookingAs(c2, roomType.id, { checkIn: dateFromToday(32), checkOut: dateFromToday(34) });
    expect(boundary.status).toBe(201);

    const twoRooms = await createBookingAs(c1, roomType.id, { checkIn: dateFromToday(40), checkOut: dateFromToday(42), rooms: 2 });
    expect(twoRooms.status).toBe(409);
    expect(twoRooms.body.error.code).toBe('ROOMS_UNAVAILABLE');

    const capacity = await createBookingAs(c1, roomType.id, { checkIn: dateFromToday(40), checkOut: dateFromToday(42), adults: 3 });
    expect(capacity.status).toBe(400);
    expect(capacity.body.error.code).toBe('CAPACITY_EXCEEDED');

    const past = await createBookingAs(c1, roomType.id, { checkIn: dateFromToday(-2), checkOut: dateFromToday(2) });
    expect(past.status).toBe(400);
    expect(past.body.error.code).toBe('CHECKIN_IN_PAST');

    const inverted = await createBookingAs(c1, roomType.id, { checkIn: dateFromToday(10), checkOut: dateFromToday(9) });
    expect(inverted.status).toBe(400);
    expect(inverted.body.error.code).toBe('INVALID_DATE_RANGE');

    const tooLong = await createBookingAs(c1, roomType.id, { checkIn: dateFromToday(10), checkOut: dateFromToday(50) });
    expect(tooLong.status).toBe(400);
    expect(tooLong.body.error.code).toBe('STAY_TOO_LONG');

    const badMethod = await createBookingAs(c1, roomType.id, { paymentMethod: 'BITCOIN' });
    expect(badMethod.status).toBe(422);

    const badDates = await createBookingAs(c1, roomType.id, { checkIn: '2026-02-31', checkOut: dateFromToday(12) });
    expect(badDates.status).toBe(422);

    const anonymous = await request(app).post('/api/v1/bookings').send({});
    expect(anonymous.status).toBe(401);
  });

  it('cancels a pay-at-hotel booking for free and releases the room', async () => {
    const roomType = await createRoomTypeWithRooms({ rooms: 1, basePrice: 100 });
    const customer = await registerCustomer('cancel');
    const created = await createBookingAs(customer, roomType.id, { checkIn: dateFromToday(15), checkOut: dateFromToday(17) });
    expect(created.status).toBe(201);

    const cancel = await request(app)
      .post(`/api/v1/bookings/${created.body.data.id}/cancel`)
      .set(bearer(customer.token))
      .send({ reason: 'Change of plans' });
    expect(cancel.status).toBe(200);
    expect(cancel.body.data.status).toBe('CANCELLED');
    expect(cancel.body.data.refundAmount).toBe('0.00');
    expect(cancel.body.data.cancellationReason).toBe('Change of plans');

    const rebook = await createBookingAs(customer, roomType.id, { checkIn: dateFromToday(15), checkOut: dateFromToday(17) });
    expect(rebook.status).toBe(201);

    const twice = await request(app).post(`/api/v1/bookings/${created.body.data.id}/cancel`).set(bearer(customer.token)).send({});
    expect(twice.status).toBe(409);
    expect(twice.body.error.code).toBe('INVALID_STATUS_TRANSITION');
  });

  it('blocks online cancellation once the arrival date has started', async () => {
    const roomType = await createRoomTypeWithRooms({ rooms: 1, basePrice: 100 });
    const customer = await registerCustomer('started');
    const created = await createBookingAs(customer, roomType.id, { checkIn: dateFromToday(0), checkOut: dateFromToday(2) });
    expect(created.status).toBe(201);

    const cancel = await request(app).post(`/api/v1/bookings/${created.body.data.id}/cancel`).set(bearer(customer.token)).send({});
    expect(cancel.status).toBe(409);
    expect(cancel.body.error.code).toBe('CANCELLATION_WINDOW_CLOSED');
  });
});

describe('front desk operations', () => {
  let reception: Session;
  beforeAll(async () => {
    reception = await loginAs(ACCOUNTS.reception.email, ACCOUNTS.reception.password);
  });

  it('runs payment collection, check-in, check-out and unlocks guest reviews', async () => {
    const roomType = await createRoomTypeWithRooms({ rooms: 1, basePrice: 100 });
    const customer = await registerCustomer('stay');
    const created = await createBookingAs(customer, roomType.id, { checkIn: dateFromToday(0), checkOut: dateFromToday(2) });
    expect(created.status).toBe(201);
    const booking = created.body.data;

    const futureBooking = await createBookingAs(customer, roomType.id, { checkIn: dateFromToday(5), checkOut: dateFromToday(7) });
    expect(futureBooking.status).toBe(201);

    const tooEarly = await request(app).post(`/api/v1/admin/bookings/${futureBooking.body.data.id}/check-in`).set(bearer(reception.token));
    expect(tooEarly.status).toBe(400);
    expect(tooEarly.body.error.code).toBe('CHECKIN_TOO_EARLY');

    const paymentId = booking.payments[0].id;
    const record = await request(app)
      .post(`/api/v1/admin/payments/${paymentId}/record`)
      .set(bearer(reception.token))
      .send({ method: 'CASH', reference: 'RC-001' });
    expect(record.status).toBe(200);
    expect(record.body.data.status).toBe('PAID');
    expect(record.body.data.paidAt).toBeTruthy();

    const doubleRecord = await request(app)
      .post(`/api/v1/admin/payments/${paymentId}/record`)
      .set(bearer(reception.token))
      .send({ method: 'CASH' });
    expect(doubleRecord.status).toBe(409);
    expect(doubleRecord.body.error.code).toBe('INVALID_PAYMENT_STATE');

    const checkIn = await request(app).post(`/api/v1/admin/bookings/${booking.id}/check-in`).set(bearer(reception.token));
    expect(checkIn.status).toBe(200);
    expect(checkIn.body.data.status).toBe('CHECKED_IN');

    const cancelCheckedIn = await request(app).post(`/api/v1/admin/bookings/${booking.id}/cancel`).set(bearer(reception.token)).send({});
    expect(cancelCheckedIn.status).toBe(409);

    const checkOut = await request(app).post(`/api/v1/admin/bookings/${booking.id}/check-out`).set(bearer(reception.token));
    expect(checkOut.status).toBe(200);
    expect(checkOut.body.data.status).toBe('CHECKED_OUT');

    const eligible = await request(app).get('/api/v1/reviews/eligible').set(bearer(customer.token));
    expect(eligible.status).toBe(200);
    expect(eligible.body.data.some((b: { bookingId: string }) => b.bookingId === booking.id)).toBe(true);

    const notCompleted = await request(app)
      .post('/api/v1/reviews')
      .set(bearer(customer.token))
      .send({ bookingId: futureBooking.body.data.id, rating: 4, comment: 'Trying to review before actually staying.' });
    expect(notCompleted.status).toBe(400);
    expect(notCompleted.body.error.code).toBe('BOOKING_NOT_COMPLETED');

    const review = await request(app)
      .post('/api/v1/reviews')
      .set(bearer(customer.token))
      .send({ bookingId: booking.id, rating: 5, title: 'Wonderful stay', comment: 'Impeccable service and a beautiful room. We will return.' });
    expect(review.status).toBe(201);
    expect(review.body.data.rating).toBe(5);
    expect(review.body.data.guestName).toMatch(/^Test G\.$/);

    const duplicate = await request(app)
      .post('/api/v1/reviews')
      .set(bearer(customer.token))
      .send({ bookingId: booking.id, rating: 4, comment: 'Trying to review the same stay twice.' });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe('ALREADY_REVIEWED');

    const publicList = await request(app).get('/api/v1/reviews').query({ roomTypeId: roomType.id });
    expect(publicList.status).toBe(200);
    expect(publicList.body.data).toHaveLength(1);
    expect(publicList.body.meta.summary).toMatchObject({ totalReviews: 1, averageRating: 5 });
    expect(publicList.body.data[0].roomType.id).toBe(roomType.id);

    const afterReview = await request(app).get('/api/v1/reviews/eligible').set(bearer(customer.token));
    expect(afterReview.body.data.some((b: { bookingId: string }) => b.bookingId === booking.id)).toBe(false);
  });

  it('supports booking search/filtering and no-show handling with room release', async () => {
    const roomType = await createRoomTypeWithRooms({ rooms: 1, basePrice: 80 });
    const customer = await registerCustomer('noshow');

    const future = await createBookingAs(customer, roomType.id, { checkIn: dateFromToday(4), checkOut: dateFromToday(6) });
    expect(future.status).toBe(201);
    const tooEarly = await request(app).post(`/api/v1/admin/bookings/${future.body.data.id}/no-show`).set(bearer(reception.token));
    expect(tooEarly.status).toBe(400);
    expect(tooEarly.body.error.code).toBe('NO_SHOW_TOO_EARLY');

    const todayBooking = await createBookingAs(customer, roomType.id, { checkIn: dateFromToday(0), checkOut: dateFromToday(2) });
    expect(todayBooking.status).toBe(201);
    const noShow = await request(app).post(`/api/v1/admin/bookings/${todayBooking.body.data.id}/no-show`).set(bearer(reception.token));
    expect(noShow.status).toBe(200);
    expect(noShow.body.data.status).toBe('NO_SHOW');
    expect(noShow.body.data.rooms.every((r: { isActive: boolean }) => r.isActive === false)).toBe(true);

    const rebook = await createBookingAs(customer, roomType.id, { checkIn: dateFromToday(0), checkOut: dateFromToday(2) });
    expect(rebook.status).toBe(201);

    const search = await request(app).get('/api/v1/admin/bookings').query({ search: todayBooking.body.data.reference }).set(bearer(reception.token));
    expect(search.status).toBe(200);
    expect(search.body.data).toHaveLength(1);
    expect(search.body.data[0].status).toBe('NO_SHOW');

    const filtered = await request(app).get('/api/v1/admin/bookings').query({ status: 'NO_SHOW', limit: 5 }).set(bearer(reception.token));
    expect(filtered.status).toBe(200);
    expect(filtered.body.data.length).toBeGreaterThanOrEqual(1);
    expect(filtered.body.data.every((b: { status: string }) => b.status === 'NO_SHOW')).toBe(true);

    const cancelled = await request(app)
      .post(`/api/v1/admin/bookings/${future.body.data.id}/cancel`)
      .set(bearer(reception.token))
      .send({ reason: 'Guest requested by phone' });
    expect(cancelled.status).toBe(200);
    expect(cancelled.body.data.status).toBe('CANCELLED');

    const confirmCancelled = await request(app).post(`/api/v1/admin/bookings/${future.body.data.id}/confirm`).set(bearer(reception.token));
    expect(confirmCancelled.status).toBe(409);
  });
});
