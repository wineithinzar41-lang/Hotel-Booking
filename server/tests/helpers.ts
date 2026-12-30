import request from 'supertest';
import app from '../src/app';
import { prisma } from '../src/lib/prisma';
import { addDays, formatDateOnly, hotelTodayDate } from '../src/lib/dates';

export { app, prisma, request };

export const ACCOUNTS = {
  owner: { email: 'owner@luxestay.com', password: 'Owner@12345' },
  manager: { email: 'manager@luxestay.com', password: 'Staff@12345' },
  reception: { email: 'reception@luxestay.com', password: 'Staff@12345' },
  accounts: { email: 'accounts@luxestay.com', password: 'Staff@12345' },
  guest: { email: 'guest@luxestay.com', password: 'Guest@12345' },
} as const;

export interface Session {
  token: string;
  cookies: Record<string, string>;
  csrfToken: string;
  user: Record<string, unknown>;
}

let counter = 0;
export function uniq(prefix = 'x'): string {
  counter += 1;
  return `${prefix}${Date.now().toString(36)}${counter.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

export function dateFromToday(days: number): string {
  return formatDateOnly(addDays(hotelTodayDate(), days));
}

export function bearer(token: string): { Authorization: string } {
  return { Authorization: `Bearer ${token}` };
}

function buildSession(res: request.Response): Session {
  const raw: string[] = (res.headers['set-cookie'] as unknown as string[] | undefined) ?? [];
  const cookies: Record<string, string> = {};
  for (const entry of raw) {
    const [pair] = entry.split(';');
    const idx = pair.indexOf('=');
    if (idx > 0) cookies[pair.slice(0, idx)] = pair.slice(idx + 1);
  }
  const accessToken = res.body?.data?.accessToken as string | undefined;
  const csrfToken = cookies.lx_csrf ?? '';
  if (!accessToken || !csrfToken) {
    throw new Error(`Login/register did not return a full session: ${JSON.stringify({ status: res.status, body: res.body })}`);
  }
  return { token: accessToken, cookies, csrfToken, user: res.body.data.user };
}

export function cookieHeader(session: Session): string {
  return Object.entries(session.cookies)
    .map(([key, value]) => `${key}=${value}`)
    .join('; ');
}

export async function loginAs(email: string, password: string): Promise<Session> {
  const res = await request(app).post('/api/v1/auth/login').send({ email, password });
  if (res.status !== 200) {
    throw new Error(`Login failed for ${email}: ${res.status} ${JSON.stringify(res.body)}`);
  }
  return buildSession(res);
}

export async function registerCustomer(prefix = 'guest'): Promise<Session & { email: string; password: string }> {
  const email = `${prefix}.${uniq()}@example.com`;
  const password = 'Guest@12345';
  const res = await request(app)
    .post('/api/v1/auth/register')
    .send({ firstName: 'Test', lastName: 'Guest', email, password, phone: '+95912345678' });
  if (res.status !== 200) {
    throw new Error(`Registration failed: ${res.status} ${JSON.stringify(res.body)}`);
  }
  return { ...buildSession(res), email, password };
}

export async function createRoomTypeWithRooms(options: { rooms?: number; basePrice?: number; maxGuests?: number } = {}) {
  const suffix = uniq('rt');
  const roomCount = options.rooms ?? 1;
  const roomType = await prisma.roomType.create({
    data: {
      name: `Test Villa ${suffix}`,
      slug: `test-villa-${suffix}`,
      descriptionEn: 'Test room type created for automated tests.',
      basePrice: options.basePrice ?? 200,
      maxGuests: options.maxGuests ?? 2,
      bedType: 'King',
      isActive: true,
      rooms: {
        create: Array.from({ length: roomCount }, (_, index) => ({
          roomNumber: `T-${suffix}-${index + 1}`,
          floor: 9,
          status: 'AVAILABLE',
          isActive: true,
        })),
      },
    },
    include: { rooms: true },
  });
  return roomType;
}

export function bookingPayload(roomTypeId: string, overrides: Record<string, unknown> = {}) {
  return {
    roomTypeId,
    checkIn: dateFromToday(12),
    checkOut: dateFromToday(14),
    adults: 1,
    children: 0,
    rooms: 1,
    paymentMethod: 'PAY_AT_HOTEL',
    specialRequests: 'Automated test booking',
    guest: {
      firstName: 'Test',
      lastName: 'Guest',
      email: 'test.guest@example.com',
      phone: '+95912345678',
      country: 'Myanmar',
    },
    ...overrides,
  };
}

export async function createBookingAs(session: Session, roomTypeId: string, overrides: Record<string, unknown> = {}) {
  const res = await request(app).post('/api/v1/bookings').set(bearer(session.token)).send(bookingPayload(roomTypeId, overrides));
  return res;
}
