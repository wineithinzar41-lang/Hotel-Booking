import { describe, expect, it } from 'vitest';
import { calculateBookingPrice, calculateCancellationRefund, serializeBreakdown } from '../../src/modules/bookings/pricing';
import { Decimal } from '../../src/lib/money';

describe('calculateBookingPrice', () => {
  it('computes subtotal, tax, service charge and total', () => {
    const price = calculateBookingPrice({ basePrice: 180, nights: 3, rooms: 2, taxRatePercent: 10, serviceChargePercent: 5 });
    expect(price.subtotal.toFixed(2)).toBe('1080.00');
    expect(price.taxAmount.toFixed(2)).toBe('108.00');
    expect(price.serviceCharge.toFixed(2)).toBe('54.00');
    expect(price.totalAmount.toFixed(2)).toBe('1242.00');
    expect(price.nightlyRate.toFixed(2)).toBe('180.00');
  });

  it('rounds tax and service charge HALF_UP to two decimals', () => {
    const price = calculateBookingPrice({ basePrice: 199.99, nights: 1, rooms: 1, taxRatePercent: 10, serviceChargePercent: 5 });
    expect(price.taxAmount.toFixed(2)).toBe('20.00');
    expect(price.serviceCharge.toFixed(2)).toBe('10.00');
    expect(price.totalAmount.toFixed(2)).toBe('229.99');
  });

  it('supports discounts without going below zero', () => {
    const discounted = calculateBookingPrice({ basePrice: 100, nights: 1, rooms: 1, taxRatePercent: 0, serviceChargePercent: 0, discountAmount: 30 });
    expect(discounted.totalAmount.toFixed(2)).toBe('70.00');
    const floored = calculateBookingPrice({ basePrice: 100, nights: 1, rooms: 1, taxRatePercent: 0, serviceChargePercent: 0, discountAmount: 500 });
    expect(floored.totalAmount.toFixed(2)).toBe('0.00');
  });

  it('handles decimal base prices without floating point drift', () => {
    const price = calculateBookingPrice({ basePrice: '0.10', nights: 3, rooms: 1, taxRatePercent: 10.5, serviceChargePercent: 5.25 });
    expect(price.subtotal.toFixed(2)).toBe('0.30');
    expect(price.taxAmount.toFixed(2)).toBe('0.03');
    expect(price.serviceCharge.toFixed(2)).toBe('0.02');
    expect(price.totalAmount.toFixed(2)).toBe('0.35');
  });

  it('rejects invalid nights or rooms', () => {
    expect(() => calculateBookingPrice({ basePrice: 100, nights: 0, rooms: 1, taxRatePercent: 10, serviceChargePercent: 5 })).toThrow();
    expect(() => calculateBookingPrice({ basePrice: 100, nights: 1.5, rooms: 1, taxRatePercent: 10, serviceChargePercent: 5 })).toThrow();
    expect(() => calculateBookingPrice({ basePrice: 100, nights: 1, rooms: 0, taxRatePercent: 10, serviceChargePercent: 5 })).toThrow();
  });

  it('serializes a breakdown with fixed two-decimal strings', () => {
    const serialized = serializeBreakdown(calculateBookingPrice({ basePrice: 180, nights: 1, rooms: 1, taxRatePercent: 10, serviceChargePercent: 5 }));
    expect(serialized).toEqual({
      nightlyRate: '180.00',
      nights: 1,
      rooms: 1,
      subtotal: '180.00',
      taxAmount: '18.00',
      serviceCharge: '9.00',
      discountAmount: '0.00',
      totalAmount: '207.00',
    });
  });
});

describe('calculateCancellationRefund', () => {
  const base = { paidAmount: 1242, totalAmount: 1242, freeCancellationHours: 48, cancellationFeePercent: 50 };

  it('refunds the full amount paid when cancelling at least 48 hours before check-in', () => {
    expect(calculateCancellationRefund({ ...base, hoursUntilCheckIn: 72 }).toFixed(2)).toBe('1242.00');
    expect(calculateCancellationRefund({ ...base, hoursUntilCheckIn: 48 }).toFixed(2)).toBe('1242.00');
  });

  it('retains the configured fee percentage of the booking total inside the cancellation window', () => {
    expect(calculateCancellationRefund({ ...base, hoursUntilCheckIn: 10 }).toFixed(2)).toBe('621.00');
  });

  it('never refunds more than was actually paid', () => {
    expect(calculateCancellationRefund({ ...base, paidAmount: 300, hoursUntilCheckIn: 10 }).toFixed(2)).toBe('0.00');
    expect(calculateCancellationRefund({ ...base, paidAmount: 1000, hoursUntilCheckIn: 10 }).toFixed(2)).toBe('379.00');
  });

  it('returns zero when nothing was paid', () => {
    const refund = calculateCancellationRefund({ ...base, paidAmount: 0, hoursUntilCheckIn: 100 });
    expect(refund.equals(new Decimal(0))).toBe(true);
  });

  it('charges the full fee when the cancellation fee is 100%', () => {
    expect(calculateCancellationRefund({ ...base, cancellationFeePercent: 100, hoursUntilCheckIn: 1 }).toFixed(2)).toBe('0.00');
  });
});
