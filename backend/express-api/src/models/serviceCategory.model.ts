import mongoose, { Schema, Document, Model } from 'mongoose';
import { jsonOptions } from '../utils/modelJson.js';

export interface IServiceCategory extends Document {
  key: string;
  name: string;
  nameUr?: string;
  icon: string;
  iconFileId?: mongoose.Types.ObjectId;
  symptoms: { en: string; ur?: string }[];
  subcategories: string[];
  isEmergency: boolean;
  isActive: boolean;
  sortOrder: number;
}

const ServiceCategorySchema = new Schema<IServiceCategory>(
  {
    key: { type: String, required: true, unique: true, uppercase: true, trim: true, match: /^[A-Z0-9_]{2,50}$/ },
    name: { type: String, required: true, trim: true, maxlength: 60 },
    nameUr: { type: String, trim: true, maxlength: 60 },
    icon: { type: String, default: 'build', trim: true },
    iconFileId: { type: Schema.Types.ObjectId, ref: 'StoredFile' },
    symptoms: { type: [{ _id: false, en: { type: String, required: true, trim: true }, ur: String }], default: [] },
    subcategories: { type: [String], default: [] },
    isEmergency: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
    sortOrder: { type: Number, default: 100 },
  },
  { timestamps: true, toJSON: jsonOptions() }
);

export const ServiceCategoryModel: Model<IServiceCategory> =
  mongoose.models.ServiceCategory || mongoose.model<IServiceCategory>('ServiceCategory', ServiceCategorySchema);
