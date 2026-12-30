import { Router } from 'express';
import * as controller from './notifications.controller';

const router = Router();

router.get('/my', ...controller.listMine);
router.post('/read-all', ...controller.markAllRead);
router.post('/:id/read', ...controller.markRead);

export default router;
