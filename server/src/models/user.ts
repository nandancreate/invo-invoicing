import { Schema, model, type HydratedDocument } from 'mongoose';

export interface UserBusiness {
  name: string;
  email: string;
  phone: string;
  address: string;
  website: string;
  gstin: string;
  signature: string;
}

export interface UserBank {
  accountName: string;
  bankName: string;
  accountNumber: string;
  ifsc: string;
  upiId: string;
}

export type PaymentTerms = 'Net 7' | 'Net 14' | 'Net 30';

export interface UserDefaults {
  invoicePrefix: string;
  paymentTerms: PaymentTerms;
  defaultGstRate: number;
}

export interface User {
  name: string;
  email: string;
  passwordHash: string;
  business: UserBusiness;
  bank: UserBank;
  defaults: UserDefaults;
  nextInvoiceSeq: number;
  createdAt: Date;
  updatedAt: Date;
}

export type UserDocument = HydratedDocument<User>;

const businessSchema = new Schema<UserBusiness>(
  {
    name: { type: String, trim: true, maxlength: 120, default: '' },
    email: { type: String, trim: true, lowercase: true, maxlength: 180, default: '' },
    phone: { type: String, trim: true, maxlength: 40, default: '' },
    address: { type: String, trim: true, maxlength: 500, default: '' },
    website: { type: String, trim: true, maxlength: 180, default: '' },
    gstin: { type: String, trim: true, uppercase: true, maxlength: 20, default: '' },
    signature: { type: String, trim: true, maxlength: 120, default: '' },
  },
  { _id: false },
);

const bankSchema = new Schema<UserBank>(
  {
    accountName: { type: String, trim: true, maxlength: 120, default: '' },
    bankName: { type: String, trim: true, maxlength: 120, default: '' },
    accountNumber: { type: String, trim: true, maxlength: 40, default: '' },
    ifsc: { type: String, trim: true, uppercase: true, maxlength: 20, default: '' },
    upiId: { type: String, trim: true, maxlength: 120, default: '' },
  },
  { _id: false },
);

const defaultsSchema = new Schema<UserDefaults>(
  {
    invoicePrefix: { type: String, trim: true, uppercase: true, maxlength: 12, default: 'INV' },
    paymentTerms: { type: String, enum: ['Net 7', 'Net 14', 'Net 30'], default: 'Net 14' },
    defaultGstRate: { type: Number, enum: [0, 5, 12, 18], default: 18 },
  },
  { _id: false },
);

const userSchema = new Schema<User>(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
    email: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      maxlength: 180,
    },
    passwordHash: { type: String, required: true, select: false },
    business: { type: businessSchema, default: () => ({}) },
    bank: { type: bankSchema, default: () => ({}) },
    defaults: { type: defaultsSchema, default: () => ({}) },
    nextInvoiceSeq: { type: Number, default: 1001, min: 1 },
  },
  { timestamps: true },
);

export const UserModel = model<User>('User', userSchema);
