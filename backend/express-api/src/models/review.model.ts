import mongoose, { Schema, Document, Model } from 'mongoose';

export interface IReview extends Document {
  requestId: mongoose.Types.ObjectId;
  customerId: mongoose.Types.ObjectId;
  mechanicId: mongoose.Types.ObjectId;
  rating: number;
  comment?: string;
  punctuality?: number;
  professionalism?: number;
  pricing?: number;
  quality?: number;
  reportedBy?: mongoose.Types.ObjectId;
  reportReason?: string;
  isHidden: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const ReviewSchema = new Schema<IReview>(
  {
    requestId: { type: Schema.Types.ObjectId, ref: 'ServiceRequest', required: true },
    customerId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    mechanicId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, trim: true, maxlength: 1000 },
    punctuality: { type: Number, min: 1, max: 5 },
    professionalism: { type: Number, min: 1, max: 5 },
    pricing: { type: Number, min: 1, max: 5 },
    quality: { type: Number, min: 1, max: 5 },
    reportedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    reportReason: { type: String, trim: true, maxlength: 500 },
    isHidden: { type: Boolean, default: false },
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

// Prevent duplicate review for same request+customer
ReviewSchema.index({ requestId: 1, customerId: 1 }, { unique: true });

export const ReviewModel: Model<IReview> =
  mongoose.models.Review || mongoose.model<IReview>('Review', ReviewSchema);

export default ReviewModel;
