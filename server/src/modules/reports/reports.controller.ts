import type { z } from 'zod';
import { asyncHandler, ok } from '../../lib/http';
import { authenticate, requirePermission } from '../../middleware/auth';
import { getValidatedQuery, validate } from '../../middleware/validate';
import * as reportsService from './reports.service';
import { reportQuerySchema } from './reports.schemas';

type ReportQuery = z.infer<typeof reportQuerySchema>;

export const revenue = [
  authenticate,
  requirePermission('reports.view'),
  validate(reportQuerySchema, 'query'),
  asyncHandler(async (req, res) => ok(res, await reportsService.getRevenueReport(getValidatedQuery<ReportQuery>(req)))),
];

export const bookings = [
  authenticate,
  requirePermission('reports.view'),
  validate(reportQuerySchema, 'query'),
  asyncHandler(async (req, res) => ok(res, await reportsService.getBookingsReport(getValidatedQuery<ReportQuery>(req)))),
];

export const occupancy = [
  authenticate,
  requirePermission('reports.view'),
  validate(reportQuerySchema, 'query'),
  asyncHandler(async (req, res) => ok(res, await reportsService.getOccupancyReport(getValidatedQuery<ReportQuery>(req)))),
];

export const dashboard = [
  authenticate,
  requirePermission('dashboard.view'),
  asyncHandler(async (_req, res) => ok(res, await reportsService.getDashboard())),
];
