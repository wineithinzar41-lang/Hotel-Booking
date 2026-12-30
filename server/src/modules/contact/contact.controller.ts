import { asyncHandler, created } from '../../lib/http';
import { publicFormLimiter } from '../../middleware/rateLimit';
import { validate } from '../../middleware/validate';
import * as contactService from './contact.service';
import { contactSchema } from './contact.schemas';

export const submit = [
  publicFormLimiter,
  validate(contactSchema),
  asyncHandler(async (req, res) => created(res, await contactService.submitContactMessage(req.body))),
];
