import { Router } from 'express';
import * as controller from './contact.controller';

const router = Router();

router.post('/', ...controller.submit);

export default router;
