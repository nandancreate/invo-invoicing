import { z } from 'zod';
import { lineItemSchema } from '../lib/money.js';
import { GST_MODES, INVOICE_STATUSES } from '../models/invoice.js';

export const objectIdSchema = z.string().regex(/^[a-f\d]{24}$/i, 'Select a valid client');

const dateOnly = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a YYYY-MM-DD date')
  .refine(
    (value) => {
      const parsed = new Date(`${value}T00:00:00.000Z`);
      return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
    },
    { message: 'Enter a valid date' },
  );

export const invoiceWriteSchema = z
  .object({
    client: objectIdSchema,
    number: z.string().trim().toUpperCase().min(2).max(48).optional(),
    project: z.string().trim().max(160).default(''),
    issueDate: dateOnly,
    dueDate: dateOnly,
    items: z.array(lineItemSchema).min(1, 'Add at least one line item').max(50),
    gstMode: z.enum(GST_MODES).default('intra'),
    notes: z.string().trim().max(2000).default(''),
    signature: z.string().trim().max(120).default(''),
    status: z.enum(INVOICE_STATUSES).default('draft'),
  })
  .superRefine((value, context) => {
    if (value.dueDate < value.issueDate) {
      context.addIssue({
        code: 'custom',
        path: ['dueDate'],
        message: 'Due date cannot be before the issue date',
      });
    }
  });

export const invoiceStatusSchema = z.object({
  status: z.enum(INVOICE_STATUSES),
});

export const invoiceQuerySchema = z.object({
  status: z.enum(['all', 'draft', 'open', 'paid', 'past_due']).default('all'),
  q: z.string().trim().max(120).optional(),
  clientId: objectIdSchema.optional(),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
});

export const nextNumberQuerySchema = z.object({
  number: z.string().trim().max(48).optional(),
});

export type InvoiceWriteInput = z.infer<typeof invoiceWriteSchema>;

export function parseDateOnly(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}
