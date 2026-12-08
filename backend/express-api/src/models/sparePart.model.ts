import mongoose, { Schema, Document, Model } from 'mongoose';

export interface ISparePart extends Document {
  sellerId: mongoose.Types.ObjectId;
  title: string;
  description: string;
  category: string;
  condition: 'NEW' | 'USED' | 'REFURBISHED';
  price: number;
  compatibleMakes: string[];
  compatibleModels: string[];
  partNumber?: string;
  photos: string[];
  isAvailable: boolean;
  viewCount: number;
  createdAt: Date;
  updatedAt: Date;
}

const SparePartSchema = new Schema<ISparePart>(
  {
    sellerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, required: true, trim: true },
    category: { type: String, required: true, trim: true },
    condition: {
      type: String,
      enum: ['NEW', 'USED', 'REFURBISHED'],
      required: true,
    },
    price: { type: Number, required: true },
    compatibleMakes: { type: [String], default: [] },
    compatibleModels: { type: [String], default: [] },
    partNumber: { type: String, trim: true },
    photos: { type: [String], default: [] },
    isAvailable: { type: Boolean, default: true },
    viewCount: { type: Number, default: 0 },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform: (_: any, ret: Record<string, any>) => {
        ret.id = ret._id;
        delete ret.__v;
        return ret;
      },
    },
  }
);

SparePartSchema.index({ title: 'text', description: 'text' });

export const SparePartModel: Model<ISparePart> =
  mongoose.models.SparePart || mongoose.model<ISparePart>('SparePart', SparePartSchema);

export default SparePartModel;
