import { Router } from 'express';
import * as controller from './bookings.admin.controller';

const router = Router();

router.get('/', ...controller.list);
router.get('/:id', ...controller.getOne);
router.post('/:id/confirm', ...controller.confirm);
router.post('/:id/check-in', ...controller.checkIn);
router.post('/:id/check-out', ...controller.checkOut);
router.post('/:id/cancel', ...controller.cancel);
router.post('/:id/no-show', ...controller.noShow);

export default router;
