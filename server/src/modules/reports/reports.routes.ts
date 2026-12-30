import { Router } from 'express';
import * as controller from './reports.controller';

export const reportsAdminRouter = Router();
reportsAdminRouter.get('/revenue', ...controller.revenue);
reportsAdminRouter.get('/bookings', ...controller.bookings);
reportsAdminRouter.get('/occupancy', ...controller.occupancy);

export const dashboardAdminRouter = Router();
dashboardAdminRouter.get('/', ...controller.dashboard);
