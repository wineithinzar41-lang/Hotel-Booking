import { Router } from 'express';
import * as controller from './bookings.controller';

const router = Router();

router.post('/', ...controller.create);
router.get('/my', ...controller.listMine);
router.get('/:id', ...controller.getOne);
router.post('/:id/cancel', ...controller.cancel);

export default router;
