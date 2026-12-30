import { Router } from 'express';
import * as controller from './auth.controller';

const router = Router();

router.post('/register', ...controller.register);
router.post('/login', ...controller.login);
router.post('/refresh', ...controller.refresh);
router.post('/logout', ...controller.logout);
router.get('/me', ...controller.me);
router.patch('/me', ...controller.updateProfile);
router.post('/change-password', ...controller.changePassword);
router.post('/forgot-password', ...controller.forgotPassword);
router.post('/reset-password', ...controller.resetPassword);

export default router;
