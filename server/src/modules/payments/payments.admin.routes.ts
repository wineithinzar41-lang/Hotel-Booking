import { Router } from 'express';
import * as controller from './payments.admin.controller';

const router = Router();

router.get('/', ...controller.list);
router.get('/:id', ...controller.getOne);
router.post('/:id/record', ...controller.record);
router.post('/:id/refund', ...controller.refund);

export default router;
