import mongoose, { Schema, Document, Model } from 'mongoose';

export type BidStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED';

export interface IBid extends Document {
  requestId: mongoose.Types.ObjectId;
  mechanicId: mongoose.Types.ObjectId;
  laborCost: number;
  partsCost: number;
  inspectionFee: number;
  totalCost: number;
  estimatedArrivalMinutes: number;
  estimatedCompletionMinutes?: number;
  acceptedCustomerBudget?: boolean;
  note?: string;
  status: BidStatus;
  score?: number;
  distanceKm?: number;
  recommendationLabel?: string;
  scoreBreakdown?: Record<string, any>;
  createdAt: Date;
  updatedAt: Date;
}

const BidSchema = new Schema<IBid>(
  {
    requestId: { type: Schema.Types.ObjectId, ref: 'ServiceRequest', required: true, index: true },
    mechanicId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    laborCost: { type: Number, required: true },
    partsCost: { type: Number, default: 0 },
    inspectionFee: { type: Number, default: 0 },
    totalCost: { type: Number, required: true },
    estimatedArrivalMinutes: { type: Number, required: true },
    estimatedCompletionMinutes: { type: Number, default: 60 },
    acceptedCustomerBudget: { type: Boolean, default: false },
    note: { type: String, trim: true },
    status: {
      type: String,
      enum: ['PENDING', 'ACCEPTED', 'REJECTED'],
      default: 'PENDING',
    },
    score: { type: Number },
    distanceKm: { type: Number },
    recommendationLabel: { type: String },
    scoreBreakdown: { type: Schema.Types.Mixed },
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

export const BidModel: Model<IBid> =
  mongoose.models.Bid || mongoose.model<IBid>('Bid', BidSchema);

export default BidModel;
