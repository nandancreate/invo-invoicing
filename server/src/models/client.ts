import { Schema, Types, model, type HydratedDocument } from 'mongoose';

export interface Client {
  owner: Types.ObjectId;
  name: string;
  email: string;
  phone: string;
  address: string;
  website: string;
  gstin: string;
  state: string;
  createdAt: Date;
  updatedAt: Date;
}

export type ClientDocument = HydratedDocument<Client>;

const clientSchema = new Schema<Client>(
  {
    owner: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true, minlength: 1, maxlength: 120 },
    email: { type: String, trim: true, lowercase: true, maxlength: 180, default: '' },
    phone: { type: String, trim: true, maxlength: 40, default: '' },
    address: { type: String, trim: true, maxlength: 500, default: '' },
    website: { type: String, trim: true, maxlength: 180, default: '' },
    gstin: { type: String, trim: true, uppercase: true, maxlength: 20, default: '' },
    state: { type: String, trim: true, maxlength: 80, default: '' },
  },
  { timestamps: true },
);

clientSchema.index({ owner: 1, name: 1 });
clientSchema.index({ owner: 1, email: 1 });

export const ClientModel = model<Client>('Client', clientSchema);
