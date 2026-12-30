import { Router } from 'express';
import * as controller from './settings.controller';

export const settingsPublicRouter = Router();
settingsPublicRouter.get('/public', ...controller.getPublic);

export const settingsAdminRouter = Router();
settingsAdminRouter.get('/', ...controller.getAdmin);
settingsAdminRouter.patch('/', ...controller.update);
