import { describe, expect, it } from 'vitest';
import { app, createBookingAs, createRoomTypeWithRooms, dateFromToday, registerCustomer, request, prisma } from '../helpers';

describe('booking concurrency safety', () => {
  it('allows exactly one of two simultaneous requests to book the last room', async () => {
    const roomType = await createRoomTypeWithRooms({ rooms: 1, basePrice: 150 });
    const [customerA, customerB] = await Promise.all([registerCustomer('raceA'), registerCustomer('raceB')]);

    const [resA, resB] = await Promise.all([
      createBookingAs(customerA, roomType.id, { checkIn: dateFromToday(25), checkOut: dateFromToday(27) }),
      createBookingAs(customerB, roomType.id, { checkIn: dateFromToday(25), checkOut: dateFromToday(27) }),
    ]);

    const statuses = [resA.status, resB.status].sort((a, b) => a - b);
    expect(statuses).toEqual([201, 409]);
    const conflictRes = resA.status === 409 ? resA : resB;
    expect(conflictRes.body.error.code).toBe('ROOMS_UNAVAILABLE');

    const activeHolds = await prisma.bookingRoom.count({
      where: {
        roomTypeId: roomType.id,
        isActive: true,
        checkInDate: { lt: new Date(`${dateFromToday(27)}T00:00:00.000Z`) },
        checkOutDate: { gt: new Date(`${dateFromToday(25)}T00:00:00.000Z`) },
      },
    });
    expect(activeHolds).toBe(1);
  });

  it('serialises five concurrent requests for three rooms so only three succeed', async () => {
    const roomType = await createRoomTypeWithRooms({ rooms: 3, basePrice: 120 });
    const customers = await Promise.all(Array.from({ length: 5 }, (_, i) => registerCustomer(`race5_${i}`)));

    const responses = await Promise.all(
      customers.map((customer) => createBookingAs(customer, roomType.id, { checkIn: dateFromToday(35), checkOut: dateFromToday(37) })),
    );
    const successes = responses.filter((r) => r.status === 201);
    const conflicts = responses.filter((r) => r.status === 409);
    expect(successes).toHaveLength(3);
    expect(conflicts).toHaveLength(2);
    expect(conflicts.every((r) => r.body.error.code === 'ROOMS_UNAVAILABLE')).toBe(true);

    const activeHolds = await prisma.bookingRoom.count({ where: { roomTypeId: roomType.id, isActive: true } });
    expect(activeHolds).toBe(3);

    // A multi-room request that cannot be satisfied atomically must not partially book.
    const extraCustomer = await registerCustomer('race_multi');
    const multi = await createBookingAs(extraCustomer, roomType.id, {
      checkIn: dateFromToday(35),
      checkOut: dateFromToday(37),
      rooms: 2,
    });
    expect(multi.status).toBe(409);
    const totalAfter = await prisma.booking.count({ where: { roomTypeId: roomType.id } });
    expect(totalAfter).toBe(3);
  });

  it('allows concurrent bookings for non-overlapping date ranges', async () => {
    const roomType = await createRoomTypeWithRooms({ rooms: 1, basePrice: 100 });
    const [customerA, customerB] = await Promise.all([registerCustomer('raceSeqA'), registerCustomer('raceSeqB')]);

    const [first, second] = await Promise.all([
      createBookingAs(customerA, roomType.id, { checkIn: dateFromToday(50), checkOut: dateFromToday(52) }),
      createBookingAs(customerB, roomType.id, { checkIn: dateFromToday(52), checkOut: dateFromToday(54) }),
    ]);
    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    expect(first.body.data.rooms[0].roomId).toBe(second.body.data.rooms[0].roomId);

    const availability = await request(app).get('/api/v1/rooms/availability').query({
      checkIn: dateFromToday(50),
      checkOut: dateFromToday(54),
      rooms: 1,
      roomTypeId: roomType.id,
    });
    expect(availability.body.data.results[0].availableRooms).toBe(0);
    expect(availability.body.data.results[0].canBook).toBe(false);
  });
});
