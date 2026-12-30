import { env } from '../config/env';

const DATE_ONLY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Parses a YYYY-MM-DD string into a UTC-midnight Date suitable for a Postgres DATE column. */
export function parseDateOnly(value: string): Date {
  if (!DATE_ONLY_RE.test(value)) {
    throw new Error(`Invalid date "${value}". Expected YYYY-MM-DD`);
  }
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw new Error(`Invalid calendar date "${value}"`);
  }
  return date;
}

export function isValidDateOnly(value: string): boolean {
  if (!DATE_ONLY_RE.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function formatDateOnly(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Hotel-local calendar date as YYYY-MM-DD, independent of server timezone. */
export function hotelToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: env.HOTEL_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

export function hotelTodayDate(now: Date = new Date()): Date {
  return parseDateOnly(hotelToday(now));
}

export function addDays(date: Date, days: number): Date {
  const next = new Date(date.getTime());
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

export function addMonths(date: Date, months: number): Date {
  const next = new Date(date.getTime());
  next.setUTCMonth(next.getUTCMonth() + months);
  return next;
}

/** Number of nights using hotel convention: check-in inclusive, check-out exclusive. */
export function nightsBetween(checkIn: Date, checkOut: Date): number {
  const ms = Date.UTC(checkOut.getUTCFullYear(), checkOut.getUTCMonth(), checkOut.getUTCDate()) -
    Date.UTC(checkIn.getUTCFullYear(), checkIn.getUTCMonth(), checkIn.getUTCDate());
  return Math.round(ms / 86_400_000);
}

/** Whole days from `from` until `to` (positive when `to` is in the future). */
export function daysUntil(from: Date, to: Date): number {
  return nightsBetween(from, to);
}

export function eachDay(from: Date, toExclusive: Date): Date[] {
  const days: Date[] = [];
  for (let cursor = new Date(from.getTime()); cursor < toExclusive; cursor = addDays(cursor, 1)) {
    days.push(new Date(cursor.getTime()));
  }
  return days;
}

export function isValidDateRange(checkIn: Date, checkOut: Date): boolean {
  return checkOut.getTime() > checkIn.getTime();
}
