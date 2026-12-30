import { Router } from 'express';
import * as controller from './rooms.controller';

const router = Router();

router.get('/', ...controller.listRooms);
router.get('/availability', ...controller.checkAvailability);
router.get('/:id', ...controller.getRoom);
router.get('/:id/calendar', ...controller.getCalendar);

export default router;
