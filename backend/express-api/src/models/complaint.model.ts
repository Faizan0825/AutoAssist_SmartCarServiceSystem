import mongoose, { Schema, Document, Model } from 'mongoose';

export type ComplaintStatus = 'OPEN' | 'IN_REVIEW' | 'RESOLVED' | 'DISMISSED';
export type ComplaintCategory = 'SERVICE_QUALITY' | 'PRICING' | 'BEHAVIOR' | 'ORDER_ISSUE' | 'OTHER';

export interface IComplaint extends Document {
  userId: mongoose.Types.ObjectId;
  requestId?: mongoose.Types.ObjectId;
  subject: string;
  category: ComplaintCategory;
  description: string;
  status: ComplaintStatus;
  adminNote?: string;
  resolvedBy?: mongoose.Types.ObjectId;
  resolvedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const ComplaintSchema = new Schema<IComplaint>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    requestId: { type: Schema.Types.ObjectId, ref: 'ServiceRequest' },
    subject: { type: String, required: true, trim: true },
    category: {
      type: String,
      enum: ['SERVICE_QUALITY', 'PRICING', 'BEHAVIOR', 'ORDER_ISSUE', 'OTHER'],
      default: 'OTHER',
    },
    description: { type: String, required: true, trim: true },
    status: {
      type: String,
      enum: ['OPEN', 'IN_REVIEW', 'RESOLVED', 'DISMISSED'],
      default: 'OPEN',
    },
    adminNote: { type: String, trim: true },
    resolvedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    resolvedAt: { type: Date },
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

export const ComplaintModel: Model<IComplaint> =
  mongoose.models.Complaint || mongoose.model<IComplaint>('Complaint', ComplaintSchema);
