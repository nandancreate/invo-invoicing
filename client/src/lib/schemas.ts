import { z } from 'zod';

const email = z.string().trim().email('Enter a valid email address');

export const loginSchema = z.object({
  email,
  password: z.string().min(1, 'Enter your password'),
});
export type LoginValues = z.infer<typeof loginSchema>;

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Enter your name').max(80),
  email,
  password: z.string().min(8, 'Use at least 8 characters').max(72),
  businessName: z.string().trim().max(120).optional(),
});
export type RegisterValues = z.infer<typeof registerSchema>;

export const forgotSchema = z.object({ email });
export type ForgotValues = z.infer<typeof forgotSchema>;

export const resetSchema = z
  .object({
    password: z.string().min(8, 'Use at least 8 characters').max(72),
    confirmPassword: z.string().min(1, 'Confirm your password'),
  })
  .refine((value) => value.password === value.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match',
  });
export type ResetValues = z.infer<typeof resetSchema>;

export const clientSchema = z.object({
  name: z.string().trim().min(1, 'Client name is required').max(120),
  email: z.union([z.literal(''), email]),
  phone: z.string().trim().max(40),
  address: z.string().trim().max(500),
  website: z.string().trim().max(180),
  gstin: z.string().trim().max(20),
  state: z.string().trim().max(80),
});
export type ClientValues = z.infer<typeof clientSchema>;

export const invoiceItemSchema = z.object({
  description: z.string().trim().min(1, 'Describe the work').max(240),
  hsnSac: z.string().trim().max(20),
  quantity: z.number().positive('Quantity must be above zero').max(100_000),
  rate: z.number().min(0, 'Rate cannot be negative').max(10_000_000_000),
  gstRate: z.number().min(0).max(100),
});

export const invoiceFormSchema = z
  .object({
    clientId: z.string().min(1, 'Select a client'),
    number: z.string().trim().max(48),
    project: z.string().trim().max(160),
    issueDate: z.string().min(1, 'Choose an issue date'),
    dueDate: z.string().min(1, 'Choose a due date'),
    gstMode: z.enum(['intra', 'inter', 'none']),
    notes: z.string().trim().max(2000),
    signature: z.string().trim().max(120),
    items: z.array(invoiceItemSchema).min(1, 'Add at least one line item').max(50),
  })
  .refine((value) => value.dueDate >= value.issueDate, {
    path: ['dueDate'],
    message: 'Due date cannot be before the issue date',
  });
export type InvoiceFormValues = z.infer<typeof invoiceFormSchema>;

export const businessSettingsSchema = z.object({
  name: z.string().trim().min(2, 'Enter your name').max(80),
  businessName: z.string().trim().max(120),
  businessEmail: z.union([z.literal(''), email]),
  phone: z.string().trim().max(40),
  address: z.string().trim().max(500),
  website: z.string().trim().max(180),
  gstin: z.string().trim().max(20),
  signature: z.string().trim().max(120),
});
export type BusinessSettingsValues = z.infer<typeof businessSettingsSchema>;

export const bankSettingsSchema = z.object({
  accountName: z.string().trim().max(120),
  bankName: z.string().trim().max(120),
  accountNumber: z.string().trim().max(40),
  ifsc: z.string().trim().max(20),
  upiId: z.string().trim().max(120),
});
export type BankSettingsValues = z.infer<typeof bankSettingsSchema>;

export const settingsStudioSchema = z.object({
  name: z.string().trim().min(2, 'Enter your name').max(80),
  businessName: z.string().trim().max(120),
  businessEmail: z.union([z.literal(''), email]),
  phone: z.string().trim().max(40),
  address: z.string().trim().max(500),
  website: z.string().trim().max(180),
  gstin: z.string().trim().max(20),
  signature: z.string().trim().max(120),
  accountName: z.string().trim().max(120),
  bankName: z.string().trim().max(120),
  accountNumber: z.string().trim().max(40),
  ifsc: z.string().trim().max(20),
  upiId: z.string().trim().max(120),
  invoicePrefix: z.string().trim().min(1, 'Enter a prefix').max(12),
  paymentTerms: z.enum(['Net 7', 'Net 14', 'Net 30']),
  defaultGstRate: z.union([z.literal(0), z.literal(5), z.literal(12), z.literal(18)]),
});
export type SettingsStudioValues = z.infer<typeof settingsStudioSchema>;
