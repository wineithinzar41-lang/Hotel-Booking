import { describe, expect, it } from 'vitest';
import {
  addDays,
  cn,
  formatDate,
  formatDateLong,
  formatDateTime,
  formatMoney,
  hotelToday,
  initials,
  nightsBetween,
  nightsLabel,
} from './format';

describe('format helpers', () => {
  it('merges class names and drops falsy values', () => {
    const hidden: string | false = false;
    expect(cn('a', hidden, undefined, 'c')).toBe('a c');
  });

  it('returns hotel-local today as YYYY-MM-DD', () => {
    expect(hotelToday()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('adds days across month and year boundaries', () => {
    expect(addDays('2026-12-30', 1)).toBe('2026-12-31');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('calculates nights and never returns a negative value', () => {
    expect(nightsBetween('2026-12-30', '2027-01-02')).toBe(3);
    expect(nightsBetween('2026-12-30', '2026-12-30')).toBe(0);
    expect(nightsBetween('2027-01-02', '2026-12-30')).toBe(0);
  });

  it('formats date-only values in UTC without off-by-one shifts', () => {
    expect(formatDate('2026-12-30')).toBe('30 Dec 2026');
    expect(formatDateLong('2026-12-30')).toContain('30 December 2026');
    expect(formatDate(null)).toBe('—');
    expect(formatDate('not-a-date')).toBe('not-a-date');
  });

  it('formats date-time values and falls back for invalid input', () => {
    expect(formatDateTime('2026-12-30T10:15:00.000Z')).toMatch(/2026/);
    expect(formatDateTime(null)).toBe('—');
    expect(formatDateTime('nonsense')).toBe('nonsense');
  });

  it('formats money with currency and compact notation', () => {
    expect(formatMoney('180.5', 'USD')).toBe('$180.50');
    expect(formatMoney(12000, 'USD', { compact: true })).toBe('$12K');
    expect(formatMoney(null, 'USD')).toBe('$0.00');
    expect(formatMoney('abc', 'USD')).toBe('USD 0.00');
  });

  it('labels singular and plural nights with or without translator', () => {
    expect(nightsLabel(1)).toBe('night');
    expect(nightsLabel(2)).toBe('nights');
    expect(nightsLabel(1, (key) => `t:${key}`)).toBe('t:common.night');
    expect(nightsLabel(3, (key) => `t:${key}`)).toBe('t:common.nights');
  });

  it('builds initials from names', () => {
    expect(initials('thiri', 'aung')).toBe('TA');
  });
});
