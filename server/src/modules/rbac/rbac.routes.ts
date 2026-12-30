import { Router } from 'express';
import * as controller from './rbac.controller';

const router = Router();

router.get('/permissions', ...controller.listPermissions);
router.get('/roles', ...controller.listRoles);
router.post('/roles', ...controller.createRole);
router.get('/roles/:id', ...controller.getRole);
router.patch('/roles/:id', ...controller.updateRole);
router.delete('/roles/:id', ...controller.deleteRole);
router.put('/roles/:id/permissions', ...controller.setRolePermissions);

export default router;
