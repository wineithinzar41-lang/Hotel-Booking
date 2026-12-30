import { describe, expect, it } from 'vitest';
import {
  generateBookingReference,
  generateTemporaryPassword,
  hashPassword,
  hashToken,
  timingSafeEqual,
  verifyPassword,
} from '../../src/lib/security';
import { addDays, formatDateOnly, hotelToday, nightsBetween, parseDateOnly } from '../../src/lib/dates';

describe('password hashing', () => {
  it('hashes and verifies a password with argon2', async () => {
    const hash = await hashPassword('Guest@12345');
    expect(hash).not.toContain('Guest@12345');
    expect(await verifyPassword(hash, 'Guest@12345')).toBe(true);
    expect(await verifyPassword(hash, 'Wrong@12345')).toBe(false);
  });

  it('returns false for malformed hash strings', async () => {
    expect(await verifyPassword('not-a-hash', 'anything')).toBe(false);
  });

  it('generates temporary passwords containing all required character classes', () => {
    for (let i = 0; i < 20; i += 1) {
      const password = generateTemporaryPassword(16);
      expect(password).toHaveLength(16);
      expect(password).toMatch(/[A-Z]/);
      expect(password).toMatch(/[a-z]/);
      expect(password).toMatch(/[0-9]/);
      expect(password).toMatch(/[!@#$%&*]/);
    }
  });

  it('creates booking references in LX-XXXXXXXX format without ambiguous characters', () => {
    for (let i = 0; i < 50; i += 1) {
      expect(generateBookingReference()).toMatch(/^LX-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$/);
    }
  });

  it('compares tokens in constant time', () => {
    expect(timingSafeEqual('abc123', 'abc123')).toBe(true);
    expect(timingSafeEqual('abc123', 'abc124')).toBe(false);
    expect(timingSafeEqual('abc', 'abcd')).toBe(false);
  });

  it('hashes tokens deterministically', () => {
    expect(hashToken('token')).toBe(hashToken('token'));
    expect(hashToken('token')).not.toBe(hashToken('other'));
  });
});

describe('date helpers', () => {
  it('parses and formats date-only values in UTC', () => {
    const date = parseDateOnly('2026-12-31');
    expect(date.toISOString()).toBe('2026-12-31T00:00:00.000Z');
    expect(formatDateOnly(date)).toBe('2026-12-31');
  });

  it('rejects malformed or impossible dates', () => {
    expect(() => parseDateOnly('2026-02-30')).toThrow();
    expect(() => parseDateOnly('31-12-2026')).toThrow();
    expect(() => parseDateOnly('2026-13-01')).toThrow();
  });

  it('counts nights as check-out minus check-in', () => {
    expect(nightsBetween(parseDateOnly('2026-12-30'), parseDateOnly('2027-01-02'))).toBe(3);
    expect(nightsBetween(parseDateOnly('2026-12-30'), parseDateOnly('2026-12-30'))).toBe(0);
  });

  it('adds days across month and year boundaries', () => {
    expect(formatDateOnly(addDays(parseDateOnly('2026-12-31'), 1))).toBe('2027-01-01');
    expect(formatDateOnly(addDays(parseDateOnly('2026-03-01'), -1))).toBe('2026-02-28');
  });

  it('returns the hotel-local date as YYYY-MM-DD', () => {
    expect(hotelToday(new Date('2026-12-30T18:30:00.000Z'))).toBe('2026-12-31');
    expect(hotelToday(new Date('2026-12-30T17:29:59.000Z'))).toBe('2026-12-30');
  });
});
