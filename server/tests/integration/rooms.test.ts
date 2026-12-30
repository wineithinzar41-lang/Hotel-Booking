import { describe, expect, it } from 'vitest';
import { ACCOUNTS, app, bearer, dateFromToday, loginAs, request, uniq } from '../helpers';

describe('public rooms & availability', () => {
  it('lists active room types with pricing context and supports search/sort', async () => {
    const res = await request(app).get('/api/v1/rooms').query({ limit: 50 });
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.meta.total).toBeGreaterThanOrEqual(5);
    expect(res.body.data.length).toBeGreaterThanOrEqual(5);
    for (const room of res.body.data) {
      expect(room).toHaveProperty('slug');
      expect(room).toHaveProperty('basePrice');
      expect(Array.isArray(room.amenities)).toBe(true);
    }

    const seedSearches: Array<[string, string]> = [
      ['standard', 'standard-room'],
      ['deluxe', 'deluxe-room'],
      ['executive', 'executive-room'],
      ['signature', 'signature-suite'],
    ];
    for (const [term, slug] of seedSearches) {
      const searched = await request(app).get('/api/v1/rooms').query({ search: term, limit: 50 });
      expect(searched.status).toBe(200);
      const match = searched.body.data.find((room: { slug: string }) => room.slug === slug);
      expect(match, `expected search "${term}" to include ${slug}`).toBeDefined();
      expect(match.basePrice).toBeTruthy();
      expect(Array.isArray(match.amenities)).toBe(true);
    }

    const priceSorted = await request(app).get('/api/v1/rooms').query({ sort: 'price_asc', limit: 50 });
    expect(priceSorted.status).toBe(200);
    const prices = priceSorted.body.data.map((room: { basePrice: string }) => Number(room.basePrice));
    expect(prices).toEqual([...prices].sort((a, b) => a - b));
  });

  it('returns room detail by id or slug with stay pricing', async () => {
    const res = await request(app).get('/api/v1/rooms/standard-room').query({ checkIn: dateFromToday(40), checkOut: dateFromToday(42), adults: 2, rooms: 1 });
    expect(res.status).toBe(200);
    expect(res.body.data.slug).toBe('standard-room');
    expect(res.body.data.price).toMatchObject({ nights: 2, rooms: 1 });
    expect(typeof res.body.data.availableRooms).toBe('number');
    expect(res.body.data.availableRooms).toBeGreaterThan(0);

    const missing = await request(app).get('/api/v1/rooms/does-not-exist');
    expect(missing.status).toBe(404);
  });

  it('checks availability and returns a booking calendar', async () => {
    const avail = await request(app).get('/api/v1/rooms/availability').query({
      checkIn: dateFromToday(45),
      checkOut: dateFromToday(47),
      adults: 2,
      rooms: 1,
      roomTypeId: 'deluxe-room',
    });
    expect(avail.status).toBe(200);
    expect(avail.body.data.nights).toBe(2);
    expect(avail.body.data.results).toHaveLength(1);
    const result = avail.body.data.results[0];
    expect(result).toMatchObject({ slug: 'deluxe-room', canBook: true, capacitySufficient: true });
    expect(result.availableRooms).toBe(result.bookableRooms);

    const calendar = await request(app).get('/api/v1/rooms/deluxe-room/calendar').query({ days: 7 });
    expect(calendar.status).toBe(200);
    expect(calendar.body.data.calendar).toHaveLength(7);
    expect(calendar.body.data.calendar[0].date).toBe(dateFromToday(0));
  });

  it('validates stay parameters on public availability', async () => {
    const badDates = await request(app).get('/api/v1/rooms/availability').query({ checkIn: '2026-13-40', checkOut: dateFromToday(5) });
    expect(badDates.status).toBe(422);
    const inverted = await request(app).get('/api/v1/rooms/availability').query({ checkIn: dateFromToday(6), checkOut: dateFromToday(5) });
    expect(inverted.status).toBe(400);
    expect(inverted.body.error.code).toBe('INVALID_DATE_RANGE');
    const past = await request(app).get('/api/v1/rooms/availability').query({ checkIn: dateFromToday(-3), checkOut: dateFromToday(2) });
    expect(past.status).toBe(400);
    expect(past.body.error.code).toBe('CHECKIN_IN_PAST');
  });
});

describe('admin room & amenity management', () => {
  it('lets the owner create a room type, rooms and images, then archive them', async () => {
    const owner = await loginAs(ACCOUNTS.owner.email, ACCOUNTS.owner.password);
    const suffix = uniq();

    const createType = await request(app)
      .post('/api/v1/admin/room-types')
      .set(bearer(owner.token))
      .send({
        name: `Garden Pavilion ${suffix}`,
        descriptionEn: 'A quiet garden pavilion with a private terrace, rain shower and dedicated butler service.',
        basePrice: 320,
        maxGuests: 3,
        bedType: 'King',
        sizeSqm: 55,
        category: 'Garden',
      });
    expect(createType.status).toBe(201);
    const roomType = createType.body.data;
    expect(roomType.id).toBeTruthy();
    expect(roomType.slug).toContain('garden-pavilion');

    const roomNumber = `G-${suffix}`.toUpperCase();
    const createRoom = await request(app)
      .post('/api/v1/admin/rooms')
      .set(bearer(owner.token))
      .send({ roomNumber, roomTypeId: roomType.id, floor: 2, status: 'AVAILABLE' });
    expect(createRoom.status).toBe(201);
    expect(createRoom.body.data.roomNumber).toBe(roomNumber);
    const roomId = createRoom.body.data.id;

    const duplicateRoom = await request(app)
      .post('/api/v1/admin/rooms')
      .set(bearer(owner.token))
      .send({ roomNumber, roomTypeId: roomType.id, floor: 2 });
    expect(duplicateRoom.status).toBe(409);
    expect(duplicateRoom.body.error.code).toBe('ROOM_NUMBER_TAKEN');

    const image = await request(app)
      .post(`/api/v1/admin/room-types/${roomType.id}/images`)
      .set(bearer(owner.token))
      .send({ url: 'https://images.unsplash.com/photo-1566073771259-6a8506099945', altEn: 'Garden Pavilion', isPrimary: true });
    expect(image.status).toBe(201);

    const publicDetail = await request(app).get(`/api/v1/rooms/${roomType.slug}`).query({ checkIn: dateFromToday(50), checkOut: dateFromToday(51) });
    expect(publicDetail.status).toBe(200);
    expect(publicDetail.body.data.name).toBe(`Garden Pavilion ${suffix}`);
    expect(publicDetail.body.data.bookableRooms).toBe(1);
    expect(publicDetail.body.data.images.length).toBeGreaterThanOrEqual(1);

    const adminRooms = await request(app).get('/api/v1/admin/rooms').query({ search: roomNumber }).set(bearer(owner.token));
    expect(adminRooms.status).toBe(200);
    expect(adminRooms.body.data.some((room: { roomNumber: string }) => room.roomNumber === roomNumber)).toBe(true);

    const archiveWithRooms = await request(app).delete(`/api/v1/admin/room-types/${roomType.id}`).set(bearer(owner.token));
    expect(archiveWithRooms.status).toBe(409);
    expect(archiveWithRooms.body.error.code).toBe('ROOM_TYPE_HAS_ACTIVE_ROOMS');

    const archiveRoom = await request(app).delete(`/api/v1/admin/rooms/${roomId}`).set(bearer(owner.token));
    expect(archiveRoom.status).toBe(200);

    const archive = await request(app).delete(`/api/v1/admin/room-types/${roomType.id}`).set(bearer(owner.token));
    expect(archive.status).toBe(200);

    const afterArchive = await request(app).get(`/api/v1/rooms/${roomType.slug}`);
    expect(afterArchive.status).toBe(404);
  });

  it('manages amenities and blocks unauthorised staff from room writes', async () => {
    const owner = await loginAs(ACCOUNTS.owner.email, ACCOUNTS.owner.password);
    const reception = await loginAs(ACCOUNTS.reception.email, ACCOUNTS.reception.password);

    const denied = await request(app)
      .post('/api/v1/admin/room-types')
      .set(bearer(reception.token))
      .send({ name: 'Nope', descriptionEn: 'This should not be allowed because reception cannot create rooms.', basePrice: 100, maxGuests: 2, bedType: 'Queen' });
    expect(denied.status).toBe(403);

    const key = `test-amenity-${uniq()}`;
    const amenity = await request(app)
      .post('/api/v1/admin/amenities')
      .set(bearer(owner.token))
      .send({ key, name: 'Private Sauna', nameMm: 'သီးသန့် ဆောနာ', icon: 'flame' });
    expect(amenity.status).toBe(201);

    const updated = await request(app)
      .patch(`/api/v1/admin/amenities/${amenity.body.data.id}`)
      .set(bearer(owner.token))
      .send({ name: 'Infrared Sauna' });
    expect(updated.status).toBe(200);

    const duplicate = await request(app)
      .post('/api/v1/admin/amenities')
      .set(bearer(owner.token))
      .send({ key, name: 'Duplicate Sauna' });
    expect(duplicate.status).toBe(409);

    const removed = await request(app).delete(`/api/v1/admin/amenities/${amenity.body.data.id}`).set(bearer(owner.token));
    expect(removed.status).toBe(200);
  });

  it('returns 503 UPLOAD_NOT_CONFIGURED for binary uploads when Cloudinary is not configured', async () => {
    const owner = await loginAs(ACCOUNTS.owner.email, ACCOUNTS.owner.password);
    const res = await request(app)
      .post('/api/v1/admin/uploads/image')
      .set(bearer(owner.token))
      .attach('image', Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]), 'tiny.png');
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('UPLOAD_NOT_CONFIGURED');
  });
});
