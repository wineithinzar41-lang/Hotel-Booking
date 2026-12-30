import { Router } from 'express';
import multer from 'multer';
import { MAX_IMAGE_BYTES } from '../../lib/cloudinary';
import * as controller from './rooms.admin.controller';

export const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_IMAGE_BYTES, files: 1 },
});

const router = Router();

router.get('/rooms', ...controller.listRooms);
router.post('/rooms', ...controller.createRoom);
router.get('/rooms/:id', ...controller.getRoom);
router.patch('/rooms/:id', ...controller.updateRoom);
router.delete('/rooms/:id', ...controller.archiveRoom);

router.get('/room-types', ...controller.listRoomTypes);
router.post('/room-types', ...controller.createRoomType);
router.get('/room-types/:id', ...controller.getRoomType);
router.patch('/room-types/:id', ...controller.updateRoomType);
router.delete('/room-types/:id', ...controller.archiveRoomType);
router.post('/room-types/:id/images', ...controller.addImage);
router.post('/room-types/:id/images/upload', imageUpload.single('image'), ...controller.uploadRoomImage);
router.patch('/room-types/:id/images/:imageId', ...controller.updateImage);
router.delete('/room-types/:id/images/:imageId', ...controller.deleteImage);

router.get('/amenities', ...controller.listAmenities);
router.post('/amenities', ...controller.createAmenity);
router.patch('/amenities/:id', ...controller.updateAmenity);
router.delete('/amenities/:id', ...controller.deleteAmenity);

router.post('/uploads/image', imageUpload.single('image'), ...controller.uploadGenericImage);

export default router;
