import { Router } from 'express';
import * as controller from './payments.controller';

const router = Router();

router.post('/webhook', controller.webhook);
router.post('/bookings/:bookingId/pay', ...controller.payForBooking);
router.post('/sandbox/:id/complete', ...controller.completeSandbox);
router.get('/:id', ...controller.getPayment);

export default router;
