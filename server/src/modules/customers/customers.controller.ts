import type { z } from 'zod';
import { asyncHandler, ok } from '../../lib/http';
import { authenticate, requirePermission } from '../../middleware/auth';
import { getValidatedQuery, validate } from '../../middleware/validate';
import * as customersService from './customers.service';
import { customerIdParamSchema, customersQuerySchema } from './customers.schemas';

type CustomersQuery = z.infer<typeof customersQuerySchema>;

export const list = [
  authenticate,
  requirePermission('customers.view'),
  validate(customersQuerySchema, 'query'),
  asyncHandler(async (req, res) => {
    const result = await customersService.listCustomers(getValidatedQuery<CustomersQuery>(req));
    ok(res, result.items, result.meta);
  }),
];

export const getOne = [
  authenticate,
  requirePermission('customers.view'),
  validate(customerIdParamSchema, 'params'),
  asyncHandler(async (req, res) => ok(res, await customersService.getCustomer(req.params.id))),
];
