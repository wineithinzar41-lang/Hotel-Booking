import { z } from 'zod';

export const contactSchema = z.object({
  name: z.string().trim().min(2, 'Please enter your name').max(80),
  email: z.string().trim().toLowerCase().email('Enter a valid email address').max(255),
  phone: z.string().trim().max(30).optional().nullable(),
  subject: z.string().trim().min(3, 'Please enter a subject').max(120),
  message: z.string().trim().min(10, 'Please share at least 10 characters').max(3000),
});

export type ContactInput = z.infer<typeof contactSchema>;
