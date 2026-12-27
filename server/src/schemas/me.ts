import { z } from 'zod';

const optionalText = (max: number) => z.string().trim().max(max).optional();

export const updateMeSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  business: z
    .object({
      name: optionalText(120),
      email: z.union([z.literal(''), z.string().trim().toLowerCase().email().max(180)]).optional(),
      phone: optionalText(40),
      address: optionalText(500),
      website: optionalText(180),
      gstin: z.string().trim().toUpperCase().max(20).optional(),
      signature: optionalText(120),
    })
    .optional(),
  bank: z
    .object({
      accountName: optionalText(120),
      bankName: optionalText(120),
      accountNumber: optionalText(40),
      ifsc: z.string().trim().toUpperCase().max(20).optional(),
      upiId: optionalText(120),
    })
    .optional(),
  defaults: z
    .object({
      invoicePrefix: z.string().trim().toUpperCase().min(1).max(12).optional(),
      paymentTerms: z.enum(['Net 7', 'Net 14', 'Net 30']).optional(),
      defaultGstRate: z.union([z.literal(0), z.literal(5), z.literal(12), z.literal(18)]).optional(),
    })
    .optional(),
});
