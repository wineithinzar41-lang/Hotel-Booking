import { Prisma } from '@prisma/client';

export type MoneyInput = Prisma.Decimal | string | number;

export const Decimal = Prisma.Decimal;

export const toDecimal = (value: MoneyInput): Prisma.Decimal => {
  if (value instanceof Prisma.Decimal) return value;
  return new Prisma.Decimal(value);
};

export const round2 = (value: MoneyInput): Prisma.Decimal => toDecimal(value).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);

export const money = (value: MoneyInput): string => round2(value).toFixed(2);

export const decimalToNumber = (value: MoneyInput): number => Number(toDecimal(value).toFixed(2));

export const percentOf = (base: MoneyInput, percent: MoneyInput): Prisma.Decimal =>
  round2(toDecimal(base).times(toDecimal(percent)).div(100));
