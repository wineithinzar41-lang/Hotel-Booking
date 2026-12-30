import type { z } from 'zod';
import { asyncHandler, ok } from '../../lib/http';
import { getValidatedQuery, validate } from '../../middleware/validate';
import {
  availabilityQuerySchema,
  calendarQuerySchema,
  publicRoomDetailQuerySchema,
  publicRoomsQuerySchema,
  roomTypeIdParamSchema,
} from './rooms.schemas';
import * as roomsService from './rooms.service';

type PublicRoomsQuery = z.infer<typeof publicRoomsQuerySchema>;
type PublicRoomDetailQuery = z.infer<typeof publicRoomDetailQuerySchema>;
type AvailabilityQuery = z.infer<typeof availabilityQuerySchema>;
type CalendarQuery = z.infer<typeof calendarQuerySchema>;

export const listRooms = [
  validate(publicRoomsQuerySchema, 'query'),
  asyncHandler(async (req, res) => {
    const query = getValidatedQuery<PublicRoomsQuery>(req);
    const result = await roomsService.listPublicRoomTypes(query);
    ok(res, result.items, {
      page: result.page,
      limit: result.limit,
      total: result.total,
      totalPages: result.totalPages,
      range: result.range,
    });
  }),
];

export const getRoom = [
  validate(roomTypeIdParamSchema, 'params'),
  validate(publicRoomDetailQuerySchema, 'query'),
  asyncHandler(async (req, res) => {
    const query = getValidatedQuery<PublicRoomDetailQuery>(req);
    const stay = query.checkIn && query.checkOut ? { checkIn: query.checkIn, checkOut: query.checkOut, rooms: query.rooms, adults: query.adults, children: query.children } : undefined;
    ok(res, await roomsService.getPublicRoomType(req.params.id, stay));
  }),
];

export const checkAvailability = [
  validate(availabilityQuerySchema, 'query'),
  asyncHandler(async (req, res) => {
    const query = getValidatedQuery<AvailabilityQuery>(req);
    ok(res, await roomsService.getAvailability(query));
  }),
];

export const getCalendar = [
  validate(roomTypeIdParamSchema, 'params'),
  validate(calendarQuerySchema, 'query'),
  asyncHandler(async (req, res) => {
    const query = getValidatedQuery<CalendarQuery>(req);
    ok(res, await roomsService.getAvailabilityCalendar(req.params.id, query.from, query.days));
  }),
];

export const listAmenitiesHandler = [
  asyncHandler(async (_req, res) => ok(res, await roomsService.listAmenities())),
];
