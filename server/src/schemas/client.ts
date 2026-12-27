import { z } from 'zod';

const blankOrEmail = z.union([
  z.literal(''),
  z.string().trim().toLowerCase().email('Enter a valid email address').max(180),
]);

export const clientWriteSchema = z.object({
  name: z.string().trim().min(1, 'Client name is required').max(120),
  email: blankOrEmail.default(''),
  phone: z.string().trim().max(40).default(''),
  address: z.string().trim().max(500).default(''),
  website: z.string().trim().max(180).default(''),
  gstin: z.string().trim().toUpperCase().max(20).default(''),
  state: z.string().trim().max(80).default(''),
});

export const clientQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
});

export type ClientInput = z.infer<typeof clientWriteSchema>;
