import mongoose, { Schema, Document, Model } from 'mongoose';

export type ComplaintStatus = 'OPEN' | 'IN_REVIEW' | 'RESOLVED' | 'DISMISSED';
export type ComplaintCategory = 'SERVICE_QUALITY' | 'PRICING' | 'BEHAVIOR' | 'ORDER_ISSUE' | 'OTHER';

export interface IComplaint extends Document {
  ticketNumber?: string;
  aboutUserId?: mongoose.Types.ObjectId;
  priority: 'LOW' | 'NORMAL' | 'HIGH';
  evidenceIds: mongoose.Types.ObjectId[];
  assignedTo?: mongoose.Types.ObjectId;
  activity: { byId: mongoose.Types.ObjectId; action: string; note?: string; at: Date }[];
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
    ticketNumber: { type: String },
    aboutUserId: { type: Schema.Types.ObjectId, ref: 'User' },
    priority: { type: String, enum: ['LOW', 'NORMAL', 'HIGH'], default: 'NORMAL' },
    evidenceIds: { type: [Schema.Types.ObjectId], default: [] },
    assignedTo: { type: Schema.Types.ObjectId, ref: 'User' },
    activity: {
      type: [
        {
          _id: false,
          byId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
          action: { type: String, required: true },
          note: String,
          at: { type: Date, default: Date.now },
        },
      ],
      default: [],
    },
    subject: { type: String, required: true, trim: true, maxlength: 150 },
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
