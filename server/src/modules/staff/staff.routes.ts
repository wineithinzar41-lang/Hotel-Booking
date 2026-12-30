import { Router } from 'express';
import * as controller from './staff.controller';

const router = Router();

router.get('/', ...controller.list);
router.post('/', ...controller.create);
router.get('/:id', ...controller.getOne);
router.patch('/:id', ...controller.update);
router.delete('/:id', ...controller.remove);
router.patch('/:id/status', ...controller.setActive);
router.post('/:id/reset-password', ...controller.resetPassword);
router.post('/:id/revoke-sessions', ...controller.revokeSessions);
router.put('/:id/permissions', ...controller.setPermissions);

export default router;
