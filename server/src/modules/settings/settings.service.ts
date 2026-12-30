import type { Hotel, Prisma } from '@prisma/client';
import type { Request } from 'express';
import { prisma } from '../../lib/prisma';
import { writeAuditLog } from '../../lib/audit';
import { decimalToNumber } from '../../lib/money';
import { getHotelOrThrow } from '../rooms/rooms.service';
import type { UpdateSettingsInput } from './settings.schemas';

export function serializeHotel(hotel: Hotel) {
  return {
    id: hotel.id,
    name: hotel.name,
    tagline: hotel.tagline,
    descriptionEn: hotel.descriptionEn,
    descriptionMm: hotel.descriptionMm,
    starRating: hotel.starRating,
    email: hotel.email,
    phone: hotel.phone,
    address: hotel.address,
    city: hotel.city,
    country: hotel.country,
    logoUrl: hotel.logoUrl,
    coverImageUrl: hotel.coverImageUrl,
    currency: hotel.currency,
    checkInTime: hotel.checkInTime,
    checkOutTime: hotel.checkOutTime,
    taxRatePercent: decimalToNumber(hotel.taxRatePercent),
    serviceChargePercent: decimalToNumber(hotel.serviceChargePercent),
    freeCancellationHours: hotel.freeCancellationHours,
    cancellationFeePercent: decimalToNumber(hotel.cancellationFeePercent),
    cancellationPolicyEn: hotel.cancellationPolicyEn,
    cancellationPolicyMm: hotel.cancellationPolicyMm,
    latitude: hotel.latitude,
    longitude: hotel.longitude,
    updatedAt: hotel.updatedAt,
  };
}

export async function getPublicSettings() {
  const hotel = await getHotelOrThrow();
  return serializeHotel(hotel);
}

export async function getAdminSettings() {
  const hotel = await getHotelOrThrow();
  const settings = await prisma.hotelSetting.findMany({ where: { hotelId: hotel.id }, orderBy: { key: 'asc' } });
  return {
    hotel: serializeHotel(hotel),
    settings: Object.fromEntries(settings.map((setting) => [setting.key, setting.value])),
  };
}

const EDITABLE_FIELDS = [
  'name',
  'tagline',
  'descriptionEn',
  'descriptionMm',
  'starRating',
  'email',
  'phone',
  'address',
  'city',
  'country',
  'logoUrl',
  'coverImageUrl',
  'currency',
  'checkInTime',
  'checkOutTime',
  'taxRatePercent',
  'serviceChargePercent',
  'freeCancellationHours',
  'cancellationFeePercent',
  'cancellationPolicyEn',
  'cancellationPolicyMm',
  'latitude',
  'longitude',
] as const satisfies ReadonlyArray<keyof UpdateSettingsInput>;

export async function updateSettings(input: UpdateSettingsInput, req: Request) {
  const hotel = await getHotelOrThrow();
  const data: Prisma.HotelUpdateInput = {};
  for (const field of EDITABLE_FIELDS) {
    const value = input[field];
    if (value === undefined) continue;
    if (['tagline', 'descriptionMm', 'logoUrl', 'coverImageUrl', 'cancellationPolicyMm'].includes(field)) {
      (data as Record<string, unknown>)[field] = value === '' ? null : value;
    } else {
      (data as Record<string, unknown>)[field] = value;
    }
  }
  const updated = await prisma.hotel.update({ where: { id: hotel.id }, data });
  const before = serializeHotel(hotel);
  const after = serializeHotel(updated);
  await writeAuditLog({
    req,
    action: 'settings.update',
    resourceType: 'Hotel',
    resourceId: hotel.id,
    summary: 'Updated hotel settings',
    before,
    after,
  });
  return after;
}
