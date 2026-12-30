import type { Prisma, RoomStatus } from '@prisma/client';
import type { Request } from 'express';
import { prisma } from '../../lib/prisma';
import { badRequest, conflict, notFound } from '../../lib/errors';
import { paginationMeta } from '../../lib/http';
import { hotelTodayDate } from '../../lib/dates';
import { writeAuditLog } from '../../lib/audit';
import { deleteImage as deleteCloudinaryImage } from '../../lib/cloudinary';

const adminRoomTypeInclude = {
  images: { orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }] },
  amenities: { include: { amenity: true } },
  _count: { select: { rooms: true } },
} satisfies Prisma.RoomTypeInclude;

type AdminRoomType = Prisma.RoomTypeGetPayload<{ include: typeof adminRoomTypeInclude }>;

export function serializeAdminRoomType(rt: AdminRoomType) {
  return {
    id: rt.id,
    name: rt.name,
    nameMm: rt.nameMm,
    slug: rt.slug,
    category: rt.category,
    descriptionEn: rt.descriptionEn,
    descriptionMm: rt.descriptionMm,
    basePrice: rt.basePrice.toFixed(2),
    maxGuests: rt.maxGuests,
    bedType: rt.bedType,
    sizeSqm: rt.sizeSqm,
    sortOrder: rt.sortOrder,
    isActive: rt.isActive,
    isArchived: Boolean(rt.deletedAt),
    roomsCount: rt._count.rooms,
    images: rt.images.map((img) => ({
      id: img.id,
      url: img.url,
      publicId: img.publicId,
      altEn: img.altEn,
      altMm: img.altMm,
      isPrimary: img.isPrimary,
      sortOrder: img.sortOrder,
    })),
    amenities: rt.amenities.map((ra) => ({
      id: ra.amenity.id,
      key: ra.amenity.key,
      name: ra.amenity.name,
      nameMm: ra.amenity.nameMm,
      icon: ra.amenity.icon,
    })),
    createdAt: rt.createdAt,
    updatedAt: rt.updatedAt,
  };
}

export async function listAdminRoomTypes(includeArchived = false) {
  const roomTypes = await prisma.roomType.findMany({
    where: includeArchived ? {} : { deletedAt: null },
    include: adminRoomTypeInclude,
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
  });
  return roomTypes.map(serializeAdminRoomType);
}

export async function getAdminRoomType(id: string) {
  const rt = await prisma.roomType.findUnique({ where: { id }, include: adminRoomTypeInclude });
  if (!rt) throw notFound('Room category not found', 'ROOM_TYPE_NOT_FOUND');
  return serializeAdminRoomType(rt);
}

async function generateUniqueSlug(name: string): Promise<string> {
  const base =
    name
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'room';
  let slug = base;
  let suffix = 2;
  while (await prisma.roomType.findUnique({ where: { slug } })) {
    slug = `${base}-${suffix}`;
    suffix += 1;
  }
  return slug;
}

export interface RoomTypeInput {
  name?: string;
  nameMm?: string | null;
  category?: string | null;
  descriptionEn?: string;
  descriptionMm?: string | null;
  basePrice?: number;
  maxGuests?: number;
  bedType?: string;
  sizeSqm?: number | null;
  sortOrder?: number;
  isActive?: boolean;
  amenityIds?: string[];
}

export interface RoomTypeCreateInput extends RoomTypeInput {
  name: string;
  descriptionEn: string;
  basePrice: number;
  maxGuests: number;
  bedType: string;
}

export async function createRoomType(input: RoomTypeCreateInput, req: Request) {
  if (input.amenityIds?.length) {
    const found = await prisma.amenity.count({ where: { id: { in: input.amenityIds } } });
    if (found !== new Set(input.amenityIds).size) throw badRequest('One or more amenities do not exist', undefined, 'INVALID_AMENITIES');
  }
  const roomType = await prisma.roomType.create({
    data: {
      name: input.name,
      nameMm: input.nameMm || null,
      slug: await generateUniqueSlug(input.name),
      category: input.category || input.name,
      descriptionEn: input.descriptionEn,
      descriptionMm: input.descriptionMm || null,
      basePrice: input.basePrice.toFixed(2),
      maxGuests: input.maxGuests,
      bedType: input.bedType,
      sizeSqm: input.sizeSqm ?? null,
      sortOrder: input.sortOrder ?? 0,
      isActive: input.isActive ?? true,
      amenities: input.amenityIds?.length ? { create: Array.from(new Set(input.amenityIds)).map((amenityId) => ({ amenityId })) } : undefined,
    },
    include: adminRoomTypeInclude,
  });
  const serialized = serializeAdminRoomType(roomType);
  await writeAuditLog({ req, action: 'room_type.create', resourceType: 'RoomType', resourceId: roomType.id, summary: `Created room category "${roomType.name}"`, after: serialized });
  return serialized;
}

export async function updateRoomType(id: string, input: RoomTypeInput, req: Request) {
  const existing = await prisma.roomType.findUnique({ where: { id }, include: adminRoomTypeInclude });
  if (!existing) throw notFound('Room category not found', 'ROOM_TYPE_NOT_FOUND');
  const before = serializeAdminRoomType(existing);

  if (input.amenityIds) {
    const unique = Array.from(new Set(input.amenityIds));
    const found = unique.length ? await prisma.amenity.count({ where: { id: { in: unique } } }) : 0;
    if (found !== unique.length) throw badRequest('One or more amenities do not exist', undefined, 'INVALID_AMENITIES');
  }

  const updated = await prisma.$transaction(async (tx) => {
    if (input.amenityIds) {
      await tx.roomAmenity.deleteMany({ where: { roomTypeId: id } });
      if (input.amenityIds.length) {
        await tx.roomAmenity.createMany({ data: Array.from(new Set(input.amenityIds)).map((amenityId) => ({ roomTypeId: id, amenityId })) });
      }
    }
    return tx.roomType.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.nameMm !== undefined ? { nameMm: input.nameMm || null } : {}),
        ...(input.category !== undefined ? { category: input.category || null } : {}),
        ...(input.descriptionEn !== undefined ? { descriptionEn: input.descriptionEn } : {}),
        ...(input.descriptionMm !== undefined ? { descriptionMm: input.descriptionMm || null } : {}),
        ...(input.basePrice !== undefined ? { basePrice: input.basePrice.toFixed(2) } : {}),
        ...(input.maxGuests !== undefined ? { maxGuests: input.maxGuests } : {}),
        ...(input.bedType !== undefined ? { bedType: input.bedType } : {}),
        ...(input.sizeSqm !== undefined ? { sizeSqm: input.sizeSqm } : {}),
        ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      },
      include: adminRoomTypeInclude,
    });
  });
  const after = serializeAdminRoomType(updated);
  await writeAuditLog({
    req,
    action: 'room_type.update',
    resourceType: 'RoomType',
    resourceId: id,
    summary: `Updated room category "${updated.name}"`,
    before: { name: before.name, basePrice: before.basePrice, maxGuests: before.maxGuests, bedType: before.bedType, isActive: before.isActive, amenityIds: before.amenities.map((a) => a.id) },
    after: { name: after.name, basePrice: after.basePrice, maxGuests: after.maxGuests, bedType: after.bedType, isActive: after.isActive, amenityIds: after.amenities.map((a) => a.id) },
  });
  return after;
}

export async function archiveRoomType(id: string, req: Request) {
  const existing = await prisma.roomType.findUnique({ where: { id }, include: { _count: { select: { rooms: true } } } });
  if (!existing) throw notFound('Room category not found', 'ROOM_TYPE_NOT_FOUND');
  if (existing.deletedAt) throw conflict('Room category is already archived', 'ALREADY_ARCHIVED');
  const activeRooms = await prisma.room.count({ where: { roomTypeId: id, isActive: true, deletedAt: null } });
  if (activeRooms > 0) {
    throw conflict(
      `This category still has ${activeRooms} active room(s). Archive or reassign those rooms first.`,
      'ROOM_TYPE_HAS_ACTIVE_ROOMS',
      { activeRooms },
    );
  }
  await prisma.roomType.update({ where: { id }, data: { isActive: false, deletedAt: new Date() } });
  await writeAuditLog({ req, action: 'room_type.archive', resourceType: 'RoomType', resourceId: id, summary: `Archived room category "${existing.name}"`, before: { name: existing.name, isActive: existing.isActive } });
  return { id, archived: true };
}

export async function attachRoomTypeImage(
  roomTypeId: string,
  input: { url: string; publicId?: string | null; altEn?: string | null; altMm?: string | null; isPrimary?: boolean },
  req?: Request,
) {
  const rt = await prisma.roomType.findUnique({ where: { id: roomTypeId } });
  if (!rt) throw notFound('Room category not found', 'ROOM_TYPE_NOT_FOUND');
  const count = await prisma.roomImage.count({ where: { roomTypeId } });
  const makePrimary = input.isPrimary ?? count === 0;
  const image = await prisma.$transaction(async (tx) => {
    if (makePrimary) await tx.roomImage.updateMany({ where: { roomTypeId, isPrimary: true }, data: { isPrimary: false } });
    return tx.roomImage.create({
      data: {
        roomTypeId,
        url: input.url,
        publicId: input.publicId ?? null,
        altEn: input.altEn || null,
        altMm: input.altMm || null,
        isPrimary: makePrimary,
        sortOrder: count,
      },
    });
  });
  if (req) {
    await writeAuditLog({ req, action: 'room_type.image_add', resourceType: 'RoomType', resourceId: roomTypeId, summary: `Added image to "${rt.name}"`, after: { imageId: image.id, url: image.url } });
  }
  return { id: image.id, url: image.url, publicId: image.publicId, altEn: image.altEn, altMm: image.altMm, isPrimary: image.isPrimary, sortOrder: image.sortOrder };
}

export async function updateRoomTypeImage(roomTypeId: string, imageId: string, input: { altEn?: string | null; altMm?: string | null; isPrimary?: boolean; sortOrder?: number }, req: Request) {
  const image = await prisma.roomImage.findFirst({ where: { id: imageId, roomTypeId } });
  if (!image) throw notFound('Image not found', 'IMAGE_NOT_FOUND');
  const updated = await prisma.$transaction(async (tx) => {
    if (input.isPrimary === true) {
      await tx.roomImage.updateMany({ where: { roomTypeId, isPrimary: true, id: { not: imageId } }, data: { isPrimary: false } });
    }
    return tx.roomImage.update({
      where: { id: imageId },
      data: {
        ...(input.altEn !== undefined ? { altEn: input.altEn || null } : {}),
        ...(input.altMm !== undefined ? { altMm: input.altMm || null } : {}),
        ...(input.isPrimary === true ? { isPrimary: true } : {}),
        ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
      },
    });
  });
  await writeAuditLog({ req, action: 'room_type.image_update', resourceType: 'RoomType', resourceId: roomTypeId, summary: 'Updated room image metadata', after: { imageId, isPrimary: updated.isPrimary } });
  return { id: updated.id, url: updated.url, publicId: updated.publicId, altEn: updated.altEn, altMm: updated.altMm, isPrimary: updated.isPrimary, sortOrder: updated.sortOrder };
}

export async function deleteRoomTypeImage(roomTypeId: string, imageId: string, req: Request) {
  const image = await prisma.roomImage.findFirst({ where: { id: imageId, roomTypeId } });
  if (!image) throw notFound('Image not found', 'IMAGE_NOT_FOUND');
  await prisma.roomImage.delete({ where: { id: imageId } });
  if (image.publicId) await deleteCloudinaryImage(image.publicId);
  if (image.isPrimary) {
    const next = await prisma.roomImage.findFirst({ where: { roomTypeId }, orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] });
    if (next) await prisma.roomImage.update({ where: { id: next.id }, data: { isPrimary: true } });
  }
  await writeAuditLog({ req, action: 'room_type.image_delete', resourceType: 'RoomType', resourceId: roomTypeId, summary: 'Deleted room image', before: { imageId, url: image.url } });
  return { id: imageId, deleted: true };
}

export interface AdminRoomsQuery {
  search?: string;
  roomTypeId?: string;
  status?: RoomStatus;
  archived: 'active' | 'archived' | 'all';
  page: number;
  limit: number;
}

export async function listAdminRooms(query: AdminRoomsQuery) {
  const where: Prisma.RoomWhereInput = {
    ...(query.roomTypeId ? { roomTypeId: query.roomTypeId } : {}),
    ...(query.status ? { status: query.status } : {}),
    ...(query.archived === 'active'
      ? { isActive: true, deletedAt: null }
      : query.archived === 'archived'
        ? { OR: [{ isActive: false }, { deletedAt: { not: null } }] }
        : {}),
    ...(query.search
      ? {
          OR: [
            { roomNumber: { contains: query.search, mode: 'insensitive' } },
            { roomType: { name: { contains: query.search, mode: 'insensitive' } } },
          ],
        }
      : {}),
  };
  const skip = (query.page - 1) * query.limit;
  const [rooms, total] = await prisma.$transaction([
    prisma.room.findMany({
      where,
      include: { roomType: { select: { id: true, name: true, slug: true, basePrice: true, maxGuests: true } } },
      orderBy: [{ roomNumber: 'asc' }],
      skip,
      take: query.limit,
    }),
    prisma.room.count({ where }),
  ]);

  const today = hotelTodayDate();
  const ids = rooms.map((r) => r.id);
  const holds = ids.length
    ? await prisma.bookingRoom.findMany({
        where: {
          roomId: { in: ids },
          isActive: true,
          checkInDate: { lte: today },
          checkOutDate: { gt: today },
          booking: { status: { in: ['PENDING', 'CONFIRMED', 'CHECKED_IN'] } },
        },
        select: {
          roomId: true,
          booking: {
            select: { id: true, reference: true, status: true, checkOutDate: true, customer: { select: { firstName: true, lastName: true } } },
          },
        },
      })
    : [];
  const holdByRoom = new Map(holds.map((h) => [h.roomId, h.booking]));

  const items = rooms.map((room) => {
    const current = holdByRoom.get(room.id);
    return {
      id: room.id,
      roomNumber: room.roomNumber,
      roomTypeId: room.roomTypeId,
      roomType: {
        id: room.roomType.id,
        name: room.roomType.name,
        slug: room.roomType.slug,
        basePrice: room.roomType.basePrice.toFixed(2),
        maxGuests: room.roomType.maxGuests,
      },
      floor: room.floor,
      status: room.status,
      isActive: room.isActive,
      isArchived: Boolean(room.deletedAt),
      notes: room.notes,
      createdAt: room.createdAt,
      updatedAt: room.updatedAt,
      currentStay: current
        ? {
            bookingId: current.id,
            reference: current.reference,
            status: current.status,
            checkOutDate: current.checkOutDate,
            guestName: `${current.customer.firstName} ${current.customer.lastName}`,
          }
        : null,
    };
  });

  return { items, meta: paginationMeta(query.page, query.limit, total) };
}

export async function getAdminRoom(id: string) {
  const room = await prisma.room.findUnique({ where: { id }, include: { roomType: true } });
  if (!room) throw notFound('Room not found', 'ROOM_NOT_FOUND');
  return room;
}

export async function createRoom(input: { roomNumber: string; roomTypeId: string; floor?: number; status?: RoomStatus; notes?: string | null }, req: Request) {
  const roomType = await prisma.roomType.findUnique({ where: { id: input.roomTypeId } });
  if (!roomType || roomType.deletedAt) throw badRequest('Room category not found', undefined, 'INVALID_ROOM_TYPE');
  const existingNumber = await prisma.room.findUnique({ where: { roomNumber: input.roomNumber } });
  if (existingNumber) {
    throw conflict(
      existingNumber.isActive
        ? `Room number "${input.roomNumber}" already exists`
        : `Room number "${input.roomNumber}" belongs to an archived room. Restore that room or choose another number.`,
      'ROOM_NUMBER_TAKEN',
    );
  }
  const room = await prisma.room.create({
    data: {
      roomNumber: input.roomNumber,
      roomTypeId: input.roomTypeId,
      floor: input.floor ?? 1,
      status: input.status ?? 'AVAILABLE',
      notes: input.notes || null,
    },
    include: { roomType: { select: { id: true, name: true } } },
  });
  await writeAuditLog({ req, action: 'room.create', resourceType: 'Room', resourceId: room.id, summary: `Created room ${room.roomNumber} (${room.roomType.name})`, after: { roomNumber: room.roomNumber, roomTypeId: room.roomTypeId, floor: room.floor, status: room.status } });
  return {
    id: room.id,
    roomNumber: room.roomNumber,
    roomTypeId: room.roomTypeId,
    roomTypeName: room.roomType.name,
    floor: room.floor,
    status: room.status,
    isActive: room.isActive,
    notes: room.notes,
  };
}

export async function updateRoom(id: string, input: { roomNumber?: string; roomTypeId?: string; floor?: number; status?: RoomStatus; notes?: string | null; isActive?: boolean }, req: Request) {
  const existing = await prisma.room.findUnique({ where: { id } });
  if (!existing) throw notFound('Room not found', 'ROOM_NOT_FOUND');
  if (input.roomTypeId) {
    const roomType = await prisma.roomType.findUnique({ where: { id: input.roomTypeId } });
    if (!roomType || roomType.deletedAt) throw badRequest('Room category not found', undefined, 'INVALID_ROOM_TYPE');
  }
  if (input.roomNumber && input.roomNumber !== existing.roomNumber) {
    const duplicate = await prisma.room.findUnique({ where: { roomNumber: input.roomNumber } });
    if (duplicate) throw conflict(`Room number "${input.roomNumber}" already exists`, 'ROOM_NUMBER_TAKEN');
  }
  if (input.isActive === true && !existing.isActive) {
    const roomType = await prisma.roomType.findUnique({ where: { id: input.roomTypeId ?? existing.roomTypeId } });
    if (!roomType || roomType.deletedAt) throw conflict('Cannot restore a room whose category is archived', 'ROOM_TYPE_ARCHIVED');
  }
  const room = await prisma.room.update({
    where: { id },
    data: {
      ...(input.roomNumber !== undefined ? { roomNumber: input.roomNumber } : {}),
      ...(input.roomTypeId !== undefined ? { roomTypeId: input.roomTypeId } : {}),
      ...(input.floor !== undefined ? { floor: input.floor } : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(input.notes !== undefined ? { notes: input.notes || null } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive, deletedAt: input.isActive ? null : existing.deletedAt ?? new Date() } : {}),
    },
  });
  await writeAuditLog({
    req,
    action: 'room.update',
    resourceType: 'Room',
    resourceId: id,
    summary: `Updated room ${room.roomNumber}`,
    before: { roomNumber: existing.roomNumber, roomTypeId: existing.roomTypeId, floor: existing.floor, status: existing.status, isActive: existing.isActive },
    after: { roomNumber: room.roomNumber, roomTypeId: room.roomTypeId, floor: room.floor, status: room.status, isActive: room.isActive },
  });
  return { id: room.id, roomNumber: room.roomNumber, roomTypeId: room.roomTypeId, floor: room.floor, status: room.status, isActive: room.isActive, notes: room.notes };
}

export async function archiveRoom(id: string, req: Request) {
  const existing = await prisma.room.findUnique({ where: { id } });
  if (!existing) throw notFound('Room not found', 'ROOM_NOT_FOUND');
  if (!existing.isActive || existing.deletedAt) throw conflict('Room is already archived', 'ALREADY_ARCHIVED');
  const today = hotelTodayDate();
  const activeHolds = await prisma.bookingRoom.count({
    where: {
      roomId: id,
      isActive: true,
      checkOutDate: { gt: today },
      booking: { status: { in: ['PENDING', 'CONFIRMED', 'CHECKED_IN'] } },
    },
  });
  if (activeHolds > 0) {
    throw conflict('This room has current or upcoming bookings. Cancel or move those bookings before archiving.', 'ROOM_HAS_ACTIVE_BOOKINGS', { activeHolds });
  }
  await prisma.room.update({ where: { id }, data: { isActive: false, deletedAt: new Date() } });
  await writeAuditLog({ req, action: 'room.archive', resourceType: 'Room', resourceId: id, summary: `Archived room ${existing.roomNumber}`, before: { roomNumber: existing.roomNumber, isActive: true } });
  return { id, archived: true };
}

export async function createAmenity(input: { key: string; name: string; nameMm?: string | null; icon?: string }, req: Request) {
  const existing = await prisma.amenity.findUnique({ where: { key: input.key } });
  if (existing) throw conflict(`Amenity key "${input.key}" already exists`, 'AMENITY_KEY_TAKEN');
  const amenity = await prisma.amenity.create({ data: { key: input.key, name: input.name, nameMm: input.nameMm || null, icon: input.icon || 'Sparkles' } });
  await writeAuditLog({ req, action: 'amenity.create', resourceType: 'Amenity', resourceId: amenity.id, summary: `Created amenity "${amenity.name}"`, after: amenity });
  return amenity;
}

export async function updateAmenity(id: string, input: { name?: string; nameMm?: string | null; icon?: string; key?: string }, req: Request) {
  const existing = await prisma.amenity.findUnique({ where: { id } });
  if (!existing) throw notFound('Amenity not found', 'AMENITY_NOT_FOUND');
  if (input.key && input.key !== existing.key) {
    const duplicate = await prisma.amenity.findUnique({ where: { key: input.key } });
    if (duplicate) throw conflict(`Amenity key "${input.key}" already exists`, 'AMENITY_KEY_TAKEN');
  }
  const amenity = await prisma.amenity.update({
    where: { id },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.nameMm !== undefined ? { nameMm: input.nameMm || null } : {}),
      ...(input.icon !== undefined ? { icon: input.icon } : {}),
    },
  });
  await writeAuditLog({ req, action: 'amenity.update', resourceType: 'Amenity', resourceId: id, summary: `Updated amenity "${amenity.name}"`, before: { name: existing.name, nameMm: existing.nameMm, icon: existing.icon }, after: { name: amenity.name, nameMm: amenity.nameMm, icon: amenity.icon } });
  return amenity;
}

export async function deleteAmenity(id: string, req: Request) {
  const existing = await prisma.amenity.findUnique({ where: { id }, include: { _count: { select: { rooms: true } } } });
  if (!existing) throw notFound('Amenity not found', 'AMENITY_NOT_FOUND');
  if (existing._count.rooms > 0) {
    throw conflict(`Amenity is assigned to ${existing._count.rooms} room categories. Remove it from them first.`, 'AMENITY_IN_USE');
  }
  await prisma.amenity.delete({ where: { id } });
  await writeAuditLog({ req, action: 'amenity.delete', resourceType: 'Amenity', resourceId: id, summary: `Deleted amenity "${existing.name}"`, before: { key: existing.key, name: existing.name } });
  return { id, deleted: true };
}
