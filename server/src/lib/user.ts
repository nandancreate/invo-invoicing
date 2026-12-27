import type { UserDocument } from '../models/user.js';

export function toPublicUser(user: UserDocument) {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    business: {
      name: user.business?.name ?? '',
      email: user.business?.email ?? '',
      phone: user.business?.phone ?? '',
      address: user.business?.address ?? '',
      website: user.business?.website ?? '',
      gstin: user.business?.gstin ?? '',
      signature: user.business?.signature ?? '',
    },
    bank: {
      accountName: user.bank?.accountName ?? '',
      bankName: user.bank?.bankName ?? '',
      accountNumber: user.bank?.accountNumber ?? '',
      ifsc: user.bank?.ifsc ?? '',
      upiId: user.bank?.upiId ?? '',
    },
    defaults: {
      invoicePrefix: user.defaults?.invoicePrefix ?? 'INV',
      paymentTerms: user.defaults?.paymentTerms ?? 'Net 14',
      defaultGstRate: user.defaults?.defaultGstRate ?? 18,
    },
    createdAt: user.createdAt,
  };
}
