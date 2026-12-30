import { Router } from 'express';
import authRoutes from '../modules/auth/auth.routes';
import roomsRoutes from '../modules/rooms/rooms.routes';
import roomsAdminRoutes from '../modules/rooms/rooms.admin.routes';
import bookingsRoutes from '../modules/bookings/bookings.routes';
import bookingsAdminRoutes from '../modules/bookings/bookings.admin.routes';
import paymentsRoutes from '../modules/payments/payments.routes';
import paymentsAdminRoutes from '../modules/payments/payments.admin.routes';
import staffRoutes from '../modules/staff/staff.routes';
import rbacRoutes from '../modules/rbac/rbac.routes';
import customersRoutes from '../modules/customers/customers.routes';
import { settingsAdminRouter, settingsPublicRouter } from '../modules/settings/settings.routes';
import { dashboardAdminRouter, reportsAdminRouter } from '../modules/reports/reports.routes';
import auditRoutes from '../modules/audit/audit.routes';
import notificationsRoutes from '../modules/notifications/notifications.routes';
import reviewsRoutes from '../modules/reviews/reviews.routes';
import contactRoutes from '../modules/contact/contact.routes';

const api = Router();

api.use('/auth', authRoutes);
api.use('/rooms', roomsRoutes);
api.use('/bookings', bookingsRoutes);
api.use('/payments', paymentsRoutes);
api.use('/reviews', reviewsRoutes);
api.use('/notifications', notificationsRoutes);
api.use('/contact', contactRoutes);
api.use('/settings', settingsPublicRouter);

const admin = Router();
admin.use('/', roomsAdminRoutes);
admin.use('/bookings', bookingsAdminRoutes);
admin.use('/payments', paymentsAdminRoutes);
admin.use('/staff', staffRoutes);
admin.use('/', rbacRoutes);
admin.use('/customers', customersRoutes);
admin.use('/settings', settingsAdminRouter);
admin.use('/reports', reportsAdminRouter);
admin.use('/dashboard', dashboardAdminRouter);
admin.use('/audit-logs', auditRoutes);
api.use('/admin', admin);

export default api;
