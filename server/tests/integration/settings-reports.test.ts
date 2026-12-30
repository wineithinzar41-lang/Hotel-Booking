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
  prisma,
  uniq,
  type Session,
} from '../helpers';

describe('hotel settings', () => {
  let owner: Session;

  beforeAll(async () => {
    owner = await loginAs(ACCOUNTS.owner.email, ACCOUNTS.owner.password);
  });

  it('exposes public hotel settings with booking policy defaults', async () => {
    const res = await request(app).get('/api/v1/settings/public');
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      name: 'LuxeStay Grand Yangon',
      currency: 'USD',
      checkInTime: '14:00',
      checkOutTime: '12:00',
      freeCancellationHours: 48,
    });
    expect(res.body.data.taxRatePercent).toBe(10);
    expect(res.body.data.serviceChargePercent).toBe(5);
    expect(res.body.data.cancellationPolicyEn.length).toBeGreaterThan(20);
  });

  it('lets the owner update tax/service settings and immediately uses them in pricing', async () => {
    const roomType = await createRoomTypeWithRooms({ rooms: 1, basePrice: 100 });
    const customer = await registerCustomer('tax');

    const update = await request(app)
      .patch('/api/v1/admin/settings')
      .set(bearer(owner.token))
      .send({ taxRatePercent: 12, serviceChargePercent: 7, tagline: 'A quieter kind of luxury' });
    expect(update.status).toBe(200);
    expect(update.body.data).toMatchObject({ taxRatePercent: 12, serviceChargePercent: 7, tagline: 'A quieter kind of luxury' });

    try {
      const publicSettings = await request(app).get('/api/v1/settings/public');
      expect(publicSettings.body.data.taxRatePercent).toBe(12);
      expect(publicSettings.body.data.serviceChargePercent).toBe(7);

      const created = await createBookingAs(customer, roomType.id, { checkIn: dateFromToday(18), checkOut: dateFromToday(19) });
      expect(created.status).toBe(201);
      expect(created.body.data).toMatchObject({ subtotal: '100.00', taxAmount: '12.00', serviceCharge: '7.00', totalAmount: '119.00' });

      const fields = (await request(app).get('/api/v1/admin/settings').set(bearer(owner.token))).body.data;
      expect(fields.hotel.name).toBe('LuxeStay Grand Yangon');
      expect(fields.hotel.taxRatePercent).toBe(12);
    } finally {
      const restore = await request(app)
        .patch('/api/v1/admin/settings')
        .set(bearer(owner.token))
        .send({ taxRatePercent: 10, serviceChargePercent: 5 });
      expect(restore.status).toBe(200);
    }

    const afterRestore = await request(app).get('/api/v1/settings/public');
    expect(afterRestore.body.data.taxRatePercent).toBe(10);
  });

  it('validates settings updates', async () => {
    const badCurrency = await request(app).patch('/api/v1/admin/settings').set(bearer(owner.token)).send({ currency: 'US' });
    expect(badCurrency.status).toBe(422);

    const badRating = await request(app).patch('/api/v1/admin/settings').set(bearer(owner.token)).send({ starRating: 9 });
    expect(badRating.status).toBe(422);

    const badTime = await request(app).patch('/api/v1/admin/settings').set(bearer(owner.token)).send({ checkInTime: '25:99' });
    expect(badTime.status).toBe(422);

    const badUrl = await request(app).patch('/api/v1/admin/settings').set(bearer(owner.token)).send({ coverImageUrl: 'not-a-url' });
    expect(badUrl.status).toBe(422);
  });
});

describe('dashboard, reports, audit logs & contact', () => {
  let owner: Session;
  let reception: Session;
  let accounts: Session;

  beforeAll(async () => {
    [owner, reception, accounts] = await Promise.all([
      loginAs(ACCOUNTS.owner.email, ACCOUNTS.owner.password),
      loginAs(ACCOUNTS.reception.email, ACCOUNTS.reception.password),
      loginAs(ACCOUNTS.accounts.email, ACCOUNTS.accounts.password),
    ]);
  });

  it('returns aggregated dashboard metrics for permitted staff', async () => {
    const res = await request(app).get('/api/v1/admin/dashboard').set(bearer(reception.token));
    expect(res.status).toBe(200);
    const data = res.body.data;
    expect(data.date).toBe(dateFromToday(0));
    expect(data.currency).toBe('USD');
    expect(data.stats).toEqual(
      expect.objectContaining({
        arrivalsToday: expect.any(Number),
        departuresToday: expect.any(Number),
        inHouse: expect.any(Number),
        totalRooms: expect.any(Number),
        occupiedRoomsTonight: expect.any(Number),
        availableRoomsTonight: expect.any(Number),
        occupancyRate: expect.any(Number),
        pendingPaymentsCount: expect.any(Number),
        pendingPaymentsAmount: expect.any(Number),
        revenueGross: expect.any(Number),
        refundsTotal: expect.any(Number),
        revenueNet: expect.any(Number),
        monthRevenue: expect.any(Number),
        bookingsToday: expect.any(Number),
      }),
    );
    expect(data.stats.totalRooms).toBeGreaterThanOrEqual(19);
    expect(data.stats.availableRoomsTonight).toBe(data.stats.totalRooms - data.stats.occupiedRoomsTonight);
    expect(Array.isArray(data.arrivals)).toBe(true);
    expect(Array.isArray(data.departures)).toBe(true);
    expect(Array.isArray(data.recentBookings)).toBe(true);
    expect(data.revenueSeries).toHaveLength(12);
    expect(data.revenueSeries[11].period).toMatch(/^\d{4}-\d{2}$/);
  });

  it('produces revenue, bookings and occupancy reports with validation', async () => {
    const from = dateFromToday(-6);
    const to = dateFromToday(0);

    const revenue = await request(app).get('/api/v1/admin/reports/revenue').query({ from, to, groupBy: 'day' }).set(bearer(accounts.token));
    expect(revenue.status).toBe(200);
    expect(revenue.body.data).toMatchObject({ from, to, groupBy: 'day', currency: 'USD' });
    expect(revenue.body.data.series).toHaveLength(7);
    expect(revenue.body.data.totals).toEqual(
      expect.objectContaining({ gross: expect.any(Number), refunds: expect.any(Number), net: expect.any(Number), transactions: expect.any(Number) }),
    );
    expect(revenue.body.data.byMethod).toHaveProperty('PAY_AT_HOTEL');
    expect(revenue.body.data.byMethod).toHaveProperty('ONLINE');

    const monthlyRevenue = await request(app)
      .get('/api/v1/admin/reports/revenue')
      .query({ from: dateFromToday(-60), to, groupBy: 'month' })
      .set(bearer(accounts.token));
    expect(monthlyRevenue.status).toBe(200);
    for (const point of monthlyRevenue.body.data.series) expect(point.period).toMatch(/^\d{4}-\d{2}$/);

    const bookings = await request(app).get('/api/v1/admin/reports/bookings').query({ from, to }).set(bearer(accounts.token));
    expect(bookings.status).toBe(200);
    expect(bookings.body.data.series).toHaveLength(7);
    expect(bookings.body.data.totals.totalBookings).toBeGreaterThanOrEqual(1);
    expect(bookings.body.data.totals).toHaveProperty('cancellationRate');
    expect(bookings.body.data.byStatus).toHaveProperty('CONFIRMED');
    expect(Array.isArray(bookings.body.data.byRoomType)).toBe(true);

    const occupancy = await request(app)
      .get('/api/v1/admin/reports/occupancy')
      .query({ from: dateFromToday(0), to: dateFromToday(6), groupBy: 'day' })
      .set(bearer(accounts.token));
    expect(occupancy.status).toBe(200);
    expect(occupancy.body.data.series).toHaveLength(7);
    expect(occupancy.body.data.totalRooms).toBeGreaterThanOrEqual(19);
    expect(occupancy.body.data.summary.days).toBe(7);
    expect(occupancy.body.data.summary.availableRoomNights).toBe(occupancy.body.data.totalRooms * 7);
    expect(occupancy.body.data.summary.occupancyRate).toBeGreaterThanOrEqual(0);

    const monthlyOccupancy = await request(app)
      .get('/api/v1/admin/reports/occupancy')
      .query({ from: dateFromToday(-40), to: dateFromToday(0), groupBy: 'month' })
      .set(bearer(accounts.token));
    expect(monthlyOccupancy.status).toBe(200);
    expect(monthlyOccupancy.body.data.series.length).toBeGreaterThanOrEqual(2);

    const inverted = await request(app).get('/api/v1/admin/reports/revenue').query({ from: dateFromToday(0), to: from }).set(bearer(accounts.token));
    expect(inverted.status).toBe(400);
    expect(inverted.body.error.code).toBe('INVALID_DATE_RANGE');

    const tooLarge = await request(app)
      .get('/api/v1/admin/reports/bookings')
      .query({ from: dateFromToday(-400), to: dateFromToday(0) })
      .set(bearer(accounts.token));
    expect(tooLarge.status).toBe(400);
    expect(tooLarge.body.error.code).toBe('RANGE_TOO_LARGE');

    const badGroup = await request(app).get('/api/v1/admin/reports/revenue').query({ groupBy: 'week' }).set(bearer(accounts.token));
    expect(badGroup.status).toBe(422);
  });

  it('records audit logs for admin actions and supports filtering', async () => {
    const res = await request(app)
      .get('/api/v1/admin/audit-logs')
      .query({ action: 'settings.', resourceType: 'Hotel', limit: 10 })
      .set(bearer(owner.token));
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeGreaterThanOrEqual(1);
    const entry = res.body.data[0];
    expect(entry.action).toBe('settings.update');
    expect(entry.actor.email).toBe(ACCOUNTS.owner.email);
    expect(entry.after).toBeTruthy();

    const search = await request(app).get('/api/v1/admin/audit-logs').query({ search: 'booking' }).set(bearer(owner.token));
    expect(search.status).toBe(200);

    const dateFiltered = await request(app)
      .get('/api/v1/admin/audit-logs')
      .query({ from: dateFromToday(0), to: dateFromToday(0) })
      .set(bearer(owner.token));
    expect(dateFiltered.status).toBe(200);

    const denied = await request(app).get('/api/v1/admin/audit-logs').set(bearer(reception.token));
    expect(denied.status).toBe(403);
  });

  it('stores contact messages and validates the submission', async () => {
    const email = `contact.${uniq()}@example.com`;
    const res = await request(app).post('/api/v1/contact').send({
      name: 'Interested Traveller',
      email,
      phone: '+95912345678',
      subject: 'Airport transfer for a suite booking',
      message: 'Could you arrange a private airport transfer for two adults arriving at 9pm?',
    });
    expect(res.status).toBe(201);
    expect(res.body.data.id).toBeTruthy();

    const stored = await prisma.contactMessage.findUnique({ where: { id: res.body.data.id } });
    expect(stored).toMatchObject({ email, subject: 'Airport transfer for a suite booking', isRead: false });

    const invalid = await request(app).post('/api/v1/contact').send({ name: 'A', email: 'not-an-email', subject: 'Hi', message: 'short' });
    expect(invalid.status).toBe(422);
    expect(invalid.body.error.code).toBe('VALIDATION_ERROR');
  });
});
