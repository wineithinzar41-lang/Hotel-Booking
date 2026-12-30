import type { z } from 'zod';
import { asyncHandler, created, ok } from '../../lib/http';
import { badRequest, serviceUnavailable } from '../../lib/errors';
import { authenticate, requirePermission } from '../../middleware/auth';
import { getValidatedQuery, validate } from '../../middleware/validate';
import { assertValidImage, uploadImage } from '../../lib/cloudinary';
import { env } from '../../config/env';
import {
  addImageSchema,
  adminRoomsQuerySchema,
  createAmenitySchema,
  createRoomSchema,
  createRoomTypeSchema,
  idParamSchema,
  imageIdParamSchema,
  updateAmenitySchema,
  updateImageSchema,
  updateRoomSchema,
  updateRoomTypeSchema,
  uploadQuerySchema,
} from './rooms.schemas';
import * as adminService from './rooms.admin.service';
import * as roomsService from './rooms.service';

type AdminRoomsQuery = z.infer<typeof adminRoomsQuerySchema>;

const staff = [authenticate];

export const listRooms = [
  ...staff,
  requirePermission('rooms.view'),
  validate(adminRoomsQuerySchema, 'query'),
  asyncHandler(async (req, res) => {
    const result = await adminService.listAdminRooms(getValidatedQuery<AdminRoomsQuery>(req));
    ok(res, result.items, result.meta);
  }),
];

export const createRoom = [
  ...staff,
  requirePermission('rooms.create'),
  validate(createRoomSchema),
  asyncHandler(async (req, res) => created(res, await adminService.createRoom(req.body, req))),
];

export const getRoom = [
  ...staff,
  requirePermission('rooms.view'),
  validate(idParamSchema, 'params'),
  asyncHandler(async (req, res) => {
    const room = await adminService.getAdminRoom(req.params.id);
    ok(res, {
      ...room,
      roomType: { ...room.roomType, basePrice: room.roomType.basePrice.toFixed(2) },
    });
  }),
];

export const updateRoom = [
  ...staff,
  requirePermission('rooms.update'),
  validate(idParamSchema, 'params'),
  validate(updateRoomSchema),
  asyncHandler(async (req, res) => ok(res, await adminService.updateRoom(req.params.id, req.body, req))),
];

export const archiveRoom = [
  ...staff,
  requirePermission('rooms.delete'),
  validate(idParamSchema, 'params'),
  asyncHandler(async (req, res) => ok(res, await adminService.archiveRoom(req.params.id, req))),
];

export const listRoomTypes = [
  ...staff,
  requirePermission('rooms.view'),
  asyncHandler(async (req, res) => ok(res, await adminService.listAdminRoomTypes(req.query.includeArchived === 'true'))),
];

export const getRoomType = [
  ...staff,
  requirePermission('rooms.view'),
  validate(idParamSchema, 'params'),
  asyncHandler(async (req, res) => ok(res, await adminService.getAdminRoomType(req.params.id))),
];

export const createRoomType = [
  ...staff,
  requirePermission('rooms.create'),
  validate(createRoomTypeSchema),
  asyncHandler(async (req, res) => created(res, await adminService.createRoomType(req.body, req))),
];

export const updateRoomType = [
  ...staff,
  requirePermission('rooms.update'),
  validate(idParamSchema, 'params'),
  validate(updateRoomTypeSchema),
  asyncHandler(async (req, res) => ok(res, await adminService.updateRoomType(req.params.id, req.body, req))),
];

export const archiveRoomType = [
  ...staff,
  requirePermission('rooms.delete'),
  validate(idParamSchema, 'params'),
  asyncHandler(async (req, res) => ok(res, await adminService.archiveRoomType(req.params.id, req))),
];

export const addImage = [
  ...staff,
  requirePermission('rooms.update'),
  validate(idParamSchema, 'params'),
  validate(addImageSchema),
  asyncHandler(async (req, res) => created(res, await adminService.attachRoomTypeImage(req.params.id, req.body, req))),
];

export const uploadRoomImage = [
  ...staff,
  requirePermission('rooms.update'),
  validate(idParamSchema, 'params'),
  asyncHandler(async (req, res) => {
    const file = req.file;
    if (!file) throw badRequest('Attach an image file in the "image" field', undefined, 'NO_FILE');
    if (!env.cloudinaryEnabled) {
      throw serviceUnavailable(
        'Cloudinary is not configured on this server. Add image URLs instead, or configure CLOUDINARY_* environment variables.',
        'UPLOAD_NOT_CONFIGURED',
      );
    }
    assertValidImage(file.buffer);
    const uploaded = await uploadImage(file.buffer, 'rooms');
    const image = await adminService.attachRoomTypeImage(
      req.params.id,
      { url: uploaded.url, publicId: uploaded.publicId, isPrimary: req.body?.isPrimary === true || req.body?.isPrimary === 'true' },
      req,
    );
    created(res, image);
  }),
];

export const updateImage = [
  ...staff,
  requirePermission('rooms.update'),
  validate(imageIdParamSchema, 'params'),
  validate(updateImageSchema),
  asyncHandler(async (req, res) => ok(res, await adminService.updateRoomTypeImage(req.params.id, req.params.imageId, req.body, req))),
];

export const deleteImage = [
  ...staff,
  requirePermission('rooms.update'),
  validate(imageIdParamSchema, 'params'),
  asyncHandler(async (req, res) => ok(res, await adminService.deleteRoomTypeImage(req.params.id, req.params.imageId, req))),
];

export const listAmenities = [
  ...staff,
  requirePermission('rooms.view'),
  asyncHandler(async (_req, res) => ok(res, await roomsService.listAmenities())),
];

export const createAmenity = [
  ...staff,
  requirePermission('rooms.create'),
  validate(createAmenitySchema),
  asyncHandler(async (req, res) => created(res, await adminService.createAmenity(req.body, req))),
];

export const updateAmenity = [
  ...staff,
  requirePermission('rooms.update'),
  validate(idParamSchema, 'params'),
  validate(updateAmenitySchema),
  asyncHandler(async (req, res) => ok(res, await adminService.updateAmenity(req.params.id, req.body, req))),
];

export const deleteAmenity = [
  ...staff,
  requirePermission('rooms.update'),
  validate(idParamSchema, 'params'),
  asyncHandler(async (req, res) => ok(res, await adminService.deleteAmenity(req.params.id, req))),
];

export const uploadGenericImage = [
  ...staff,
  requirePermission('rooms.update', 'settings.manage'),
  validate(uploadQuerySchema, 'query'),
  asyncHandler(async (req, res) => {
    const file = req.file;
    if (!file) throw badRequest('Attach an image file in the "image" field', undefined, 'NO_FILE');
    if (!env.cloudinaryEnabled) {
      throw serviceUnavailable(
        'Cloudinary is not configured on this server. You can still provide an image URL.',
        'UPLOAD_NOT_CONFIGURED',
      );
    }
    assertValidImage(file.buffer);
    const folder = getValidatedQuery<z.infer<typeof uploadQuerySchema>>(req).folder;
    created(res, await uploadImage(file.buffer, folder));
  }),
];
