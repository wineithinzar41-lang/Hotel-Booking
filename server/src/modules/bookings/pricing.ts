import type { Prisma } from '@prisma/client';
import { Decimal, round2, toDecimal, type MoneyInput } from '../../lib/money';

export interface PricingParams {
  basePrice: MoneyInput;
  nights: number;
  rooms: number;
  taxRatePercent: MoneyInput;
  serviceChargePercent: MoneyInput;
  discountAmount?: MoneyInput;
}

export interface PriceBreakdown {
  nightlyRate: Prisma.Decimal;
  nights: number;
  rooms: number;
  subtotal: Prisma.Decimal;
  taxAmount: Prisma.Decimal;
  serviceCharge: Prisma.Decimal;
  discountAmount: Prisma.Decimal;
  totalAmount: Prisma.Decimal;
}

/**
 * Authoritative server-side price calculation.
 * subtotal = nightlyRate * nights * rooms
 * tax      = subtotal * taxRatePercent / 100
 * service  = subtotal * serviceChargePercent / 100
 * total    = subtotal + tax + service - discount
 */
export function calculateBookingPrice(params: PricingParams): PriceBreakdown {
  if (!Number.isInteger(params.nights) || params.nights < 1) {
    throw new Error('nights must be a positive integer');
  }
  if (!Number.isInteger(params.rooms) || params.rooms < 1) {
    throw new Error('rooms must be a positive integer');
  }

  const nightlyRate = round2(params.basePrice);
  const subtotal = round2(nightlyRate.times(params.nights).times(params.rooms));
  const taxAmount = round2(subtotal.times(toDecimal(params.taxRatePercent)).div(100));
  const serviceCharge = round2(subtotal.times(toDecimal(params.serviceChargePercent)).div(100));
  const discountAmount = round2(params.discountAmount ?? 0);
  const rawTotal = subtotal.plus(taxAmount).plus(serviceCharge).minus(discountAmount);
  const totalAmount = round2(rawTotal.isNegative() ? new Decimal(0) : rawTotal);

  return { nightlyRate, nights: params.nights, rooms: params.rooms, subtotal, taxAmount, serviceCharge, discountAmount, totalAmount };
}

export interface CancellationRefundParams {
  paidAmount: MoneyInput;
  totalAmount: MoneyInput;
  hoursUntilCheckIn: number;
  freeCancellationHours: number;
  cancellationFeePercent: MoneyInput;
}

/**
 * Refund policy:
 * - Cancelling at least `freeCancellationHours` before the check-in date => full refund of amount paid.
 * - Later cancellations => a fee of `cancellationFeePercent`% of the booking total is retained.
 * - Refund can never exceed the amount actually paid.
 */
export function calculateCancellationRefund(params: CancellationRefundParams): Prisma.Decimal {
  const paid = round2(params.paidAmount);
  if (paid.lessThanOrEqualTo(0)) return round2(0);
  if (params.hoursUntilCheckIn >= params.freeCancellationHours) return paid;
  const fee = round2(toDecimal(params.totalAmount).times(toDecimal(params.cancellationFeePercent)).div(100));
  const refund = paid.minus(fee);
  return round2(refund.isNegative() ? new Decimal(0) : refund);
}

export function serializeBreakdown(breakdown: PriceBreakdown): Record<string, string | number> {
  return {
    nightlyRate: breakdown.nightlyRate.toFixed(2),
    nights: breakdown.nights,
    rooms: breakdown.rooms,
    subtotal: breakdown.subtotal.toFixed(2),
    taxAmount: breakdown.taxAmount.toFixed(2),
    serviceCharge: breakdown.serviceCharge.toFixed(2),
    discountAmount: breakdown.discountAmount.toFixed(2),
    totalAmount: breakdown.totalAmount.toFixed(2),
  };
}
