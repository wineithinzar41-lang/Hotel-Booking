import { Router } from 'express';
import * as controller from './reviews.controller';

const router = Router();

router.get('/', ...controller.list);
router.get('/eligible', ...controller.eligible);
router.post('/', ...controller.create);

export default router;
